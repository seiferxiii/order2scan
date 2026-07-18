import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";
import { discountType, paymentMethod } from "./validators";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const phpMoney = v.object({
  amount: v.number(),
  currency: v.literal("PHP"),
});

type SessionBill = {
  orders: Array<Doc<"orders"> & { items: Doc<"orderItems">[] }>;
  payments: Doc<"payments">[];
  total: { amount: number; currency: "PHP" };
  paid: { amount: number; currency: "PHP" };
  balance: { amount: number; currency: "PHP" };
};

export const floor = query({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await ctx.db.get(args.storeId);

    if (!store || store.status !== "active") {
      return [];
    }

    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.cashierUse,
      storeId: store._id,
    });

    const tables = await ctx.db
      .query("tables")
      .withIndex("by_store", (q) => q.eq("storeId", store._id))
      .collect();

    return await Promise.all(
      tables
        .filter((table) => table.status !== "archived")
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map(async (table) => {
          const sessionWithBill = await findCashierSessionForTable(ctx, table._id);
          const session = sessionWithBill?.session ?? null;
          const bill = sessionWithBill?.bill ?? emptyBill();

          return {
            table,
            session,
            runningBill: bill.balance,
            orderCount: bill.orders.length,
            itemCount: bill.orders.reduce(
              (count: number, order: SessionBill["orders"][number]) => count + order.items.length,
              0,
            ),
          };
        }),
    );
  },
});

async function findCashierSessionForTable(ctx: QueryCtx, tableId: Id<"tables">) {
  const sessions = await ctx.db
    .query("tableSessions")
    .withIndex("by_table_status", (q) => q.eq("tableId", tableId).eq("status", "active"))
    .collect();

  const sessionsWithBills = await Promise.all(
    sessions.map(async (session) => ({
      session,
      bill: await calculateSessionBill(ctx, session._id),
    })),
  );

  return (
    sessionsWithBills.sort((left, right) => {
      const leftHasActivity = hasBillActivity(left.bill);
      const rightHasActivity = hasBillActivity(right.bill);
      if (leftHasActivity !== rightHasActivity) return leftHasActivity ? -1 : 1;
      return right.session.lastActivityAt - left.session.lastActivityAt;
    })[0] ?? null
  );
}

function hasBillActivity(bill: SessionBill) {
  return bill.orders.length > 0 || bill.payments.length > 0 || bill.total.amount > 0;
}

export const bill = query({
  args: {
    tableSessionId: v.id("tableSessions"),
  },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.tableSessionId);

    if (!session) {
      return null;
    }

    await requireMerchantStaff(ctx, {
      merchantId: session.merchantId,
      permission: permissions.cashierUse,
      storeId: session.storeId,
    });

    return await calculateSessionBill(ctx, session._id);
  },
});

export const menuItems = query({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await ctx.db.get(args.storeId);

    if (!store || store.status !== "active") {
      return [];
    }

    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.cashierUse,
      storeId: store._id,
    });

    const [categories, items] = await Promise.all([
      ctx.db
        .query("categories")
        .withIndex("by_store", (q) => q.eq("storeId", store._id))
        .collect(),
      ctx.db
        .query("menuItems")
        .withIndex("by_store", (q) => q.eq("storeId", store._id))
        .collect(),
    ]);
    const categoriesById = new Map(categories.map((category) => [category._id, category]));

    return items
      .filter((item) => item.availability === "available")
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((item) => ({
        _id: item._id,
        name: item.name,
        sku: item.sku,
        price: item.price,
        categoryName: categoriesById.get(item.categoryId)?.name ?? "Menu",
        preparationTimeMinutes: item.preparationTimeMinutes,
      }));
  },
});

export const addMenuItem = mutation({
  args: {
    tableSessionId: v.id("tableSessions"),
    menuItemId: v.id("menuItems"),
    quantity: v.number(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.quantity) || args.quantity < 1) {
      throw new Error("Quantity must be at least 1.");
    }

    const session = await requireActiveSession(ctx, args.tableSessionId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: session.merchantId,
      permission: permissions.cashierUse,
      storeId: session.storeId,
    });
    const item = await ctx.db.get(args.menuItemId);

    if (!item || item.storeId !== session.storeId || item.availability !== "available") {
      throw new Error("Available menu item not found.");
    }

    const now = Date.now();
    const lineTotal = item.price.amount * args.quantity;
    const orderId = await ctx.db.insert("orders", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      tableId: session.tableId,
      tableSessionId: session._id,
      orderNumber: await generateManualOrderNumber(ctx, session.storeId, now),
      status: "served",
      subtotal: { amount: lineTotal, currency: "PHP" },
      total: { amount: lineTotal, currency: "PHP" },
      paymentStatus: "unpaid",
      customerNotes: trimOptional(args.notes),
      submittedAt: now,
      servedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("orderItems", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      orderId,
      tableSessionId: session._id,
      snapshot: {
        menuItemId: item._id,
        name: item.name,
        sku: item.sku,
        basePrice: item.price.amount,
        quantity: args.quantity,
        selectedModifiers: [],
        specialInstructions: trimOptional(args.notes),
        lineTotal,
      },
      status: "served",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      actorUserId: staffMember.userId,
      activityType: "manual_item_added",
      summary: `Menu item "${item.name}" added by cashier.`,
      metadata: { orderId, menuItemId: item._id },
      createdAt: now,
    });

    return orderId;
  },
});

export const addManualItem = mutation({
  args: {
    tableSessionId: v.id("tableSessions"),
    name: v.string(),
    price: phpMoney,
    quantity: v.number(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.quantity) || args.quantity < 1) {
      throw new Error("Quantity must be at least 1.");
    }
    if (!Number.isFinite(args.price.amount) || args.price.amount < 0) {
      throw new Error("Price must be zero or greater.");
    }

    const session = await requireActiveSession(ctx, args.tableSessionId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: session.merchantId,
      permission: permissions.cashierUse,
      storeId: session.storeId,
    });
    const now = Date.now();
    const lineTotal = args.price.amount * args.quantity;
    const orderId = await ctx.db.insert("orders", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      tableId: session.tableId,
      tableSessionId: session._id,
      orderNumber: await generateManualOrderNumber(ctx, session.storeId, now),
      status: "served",
      subtotal: { amount: lineTotal, currency: "PHP" },
      total: { amount: lineTotal, currency: "PHP" },
      paymentStatus: "unpaid",
      customerNotes: trimOptional(args.notes),
      submittedAt: now,
      servedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("orderItems", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      orderId,
      tableSessionId: session._id,
      snapshot: {
        name: args.name.trim(),
        basePrice: args.price.amount,
        quantity: args.quantity,
        selectedModifiers: [],
        specialInstructions: trimOptional(args.notes),
        lineTotal,
      },
      status: "served",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      actorUserId: staffMember.userId,
      activityType: "manual_item_added",
      summary: `Manual item "${args.name.trim()}" added.`,
      metadata: { orderId },
      createdAt: now,
    });

    return orderId;
  },
});

export const applyDiscount = mutation({
  args: {
    orderId: v.id("orders"),
    type: discountType,
    value: v.number(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const order = await requireOrder(ctx, args.orderId);
    await requireMerchantStaff(ctx, {
      merchantId: order.merchantId,
      permission: permissions.cashierUse,
      storeId: order.storeId,
    });

    if (order.paymentStatus === "paid" || order.status === "closed") {
      throw new Error("Paid or closed orders cannot be discounted.");
    }

    const amount =
      args.type === "fixed" ? args.value : Math.round(order.subtotal.amount * (args.value / 100));
    const discountAmount = Math.min(Math.max(amount, 0), order.subtotal.amount);
    const total = order.subtotal.amount - discountAmount;

    await ctx.db.patch(order._id, {
      discount: {
        type: args.type,
        value: args.value,
        amount: { amount: discountAmount, currency: "PHP" },
        reason: trimOptional(args.reason),
      },
      total: { amount: total, currency: "PHP" },
      updatedAt: Date.now(),
    });
  },
});

export const receivePayment = mutation({
  args: {
    tableSessionId: v.id("tableSessions"),
    method: paymentMethod,
    amount: phpMoney,
    referenceNumber: v.optional(v.string()),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const session = await requireActiveSession(ctx, args.tableSessionId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: session.merchantId,
      permission: permissions.cashierUse,
      storeId: session.storeId,
    });

    if (args.amount.amount <= 0) {
      throw new Error("Payment amount must be greater than zero.");
    }

    const now = Date.now();
    const paymentId = await ctx.db.insert("payments", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      tableSessionId: session._id,
      method: args.method,
      status: "paid",
      amount: args.amount,
      referenceNumber: trimOptional(args.referenceNumber),
      receivedByUserId: staffMember.userId,
      paidAt: now,
      notes: trimOptional(args.notes),
      createdAt: now,
      updatedAt: now,
    });

    await refreshPaymentStatus(ctx, session._id);

    await ctx.db.insert("notifications", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      type: "payment_received",
      title: "Payment received",
      body: `Payment of PHP ${args.amount.amount} received.`,
      metadata: { paymentId, tableSessionId: session._id },
      createdAt: now,
    });

    return paymentId;
  },
});

export const closeTable = mutation({
  args: {
    tableSessionId: v.id("tableSessions"),
  },
  handler: async (ctx, args) => {
    const session = await requireActiveSession(ctx, args.tableSessionId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: session.merchantId,
      permission: permissions.cashierUse,
      storeId: session.storeId,
    });
    const currentBill = await calculateSessionBill(ctx, session._id);

    if (currentBill.balance.amount > 0) {
      throw new Error("Table cannot be closed until the bill is paid.");
    }

    const now = Date.now();
    await ctx.db.patch(session._id, {
      status: "closed",
      closedAt: now,
      closedByUserId: staffMember.userId,
      lastActivityAt: now,
    });
    await ctx.db.patch(session.tableId, {
      status: "available",
      updatedAt: now,
    });

    for (const order of currentBill.orders) {
      if (order.status !== "closed" && order.status !== "cancelled") {
        await ctx.db.patch(order._id, {
          status: "closed",
          closedAt: now,
          updatedAt: now,
        });
      }
    }

    await ctx.db.insert("notifications", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      type: "table_cleared",
      title: "Table cleared",
      metadata: { tableId: session.tableId, tableSessionId: session._id },
      createdAt: now,
    });
  },
});

async function calculateSessionBill(ctx: MutationCtx | QueryCtx, sessionId: Id<"tableSessions">) {
  const orders = await ctx.db
    .query("orders")
    .withIndex("by_session", (q) => q.eq("tableSessionId", sessionId))
    .collect();
  const payments = await ctx.db
    .query("payments")
    .withIndex("by_session", (q) => q.eq("tableSessionId", sessionId))
    .collect();
  const ordersWithItems = await Promise.all(
    orders.map(async (order) => ({
      ...order,
      items: await ctx.db
        .query("orderItems")
        .withIndex("by_order", (q) => q.eq("orderId", order._id))
        .collect(),
    })),
  );
  const payableOrders = orders.filter((order) => order.status !== "cancelled");
  const total = payableOrders.reduce((sum, order) => sum + order.total.amount, 0);
  const paid = payments
    .filter((payment) => payment.status === "paid")
    .reduce((sum, payment) => sum + payment.amount.amount, 0);

  return {
    orders: ordersWithItems,
    payments,
    total: { amount: total, currency: "PHP" as const },
    paid: { amount: paid, currency: "PHP" as const },
    balance: { amount: Math.max(total - paid, 0), currency: "PHP" as const },
  };
}

async function refreshPaymentStatus(ctx: MutationCtx, sessionId: Id<"tableSessions">) {
  const currentBill = await calculateSessionBill(ctx, sessionId);
  const now = Date.now();
  const fullyPaid = currentBill.balance.amount <= 0;

  for (const order of currentBill.orders) {
    if (order.status === "cancelled") continue;
    await ctx.db.patch(order._id, {
      paymentStatus: fullyPaid ? "paid" : "pending",
      ...(fullyPaid ? { status: "paid", paidAt: now } : {}),
      updatedAt: now,
    });
  }

  if (fullyPaid && currentBill.orders.length > 0) {
    const session = await ctx.db.get(sessionId);
    if (session) {
      await ctx.db.patch(session.tableId, {
        status: "pending_payment",
        updatedAt: now,
      });
    }
  }
}

async function requireActiveSession(ctx: MutationCtx, sessionId: Id<"tableSessions">) {
  const session = await ctx.db.get(sessionId);

  if (!session || session.status !== "active") {
    throw new Error("Active table session not found.");
  }

  return session;
}

async function requireOrder(ctx: MutationCtx, orderId: Id<"orders">) {
  const order = await ctx.db.get(orderId);

  if (!order) {
    throw new Error("Order not found.");
  }

  return order;
}

async function generateManualOrderNumber(ctx: MutationCtx, storeId: Id<"stores">, now: number) {
  const orders = await ctx.db
    .query("orders")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();

  return `M-${new Date(now).toISOString().slice(0, 10).replaceAll("-", "")}-${(orders.length + 1)
    .toString()
    .padStart(4, "0")}`;
}

function emptyBill() {
  return {
    orders: [],
    payments: [],
    total: { amount: 0, currency: "PHP" as const },
    paid: { amount: 0, currency: "PHP" as const },
    balance: { amount: 0, currency: "PHP" as const },
  };
}

function trimOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
