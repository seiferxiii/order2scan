import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";
import { buildOrderItemSnapshots } from "./menu";
import { findActiveSessionByToken } from "./sessions";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const cartItemInput = v.object({
  menuItemId: v.id("menuItems"),
  quantity: v.number(),
  variantId: v.optional(v.id("variants")),
  modifierOptionIds: v.array(v.id("modifierOptions")),
  specialInstructions: v.optional(v.string()),
});

const statusTransitionTargets = v.union(
  v.literal("accepted"),
  v.literal("preparing"),
  v.literal("ready"),
  v.literal("served"),
  v.literal("cancelled"),
);

const allowedTransitions = {
  draft: ["submitted", "cancelled"],
  submitted: ["accepted", "cancelled"],
  accepted: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["served", "cancelled"],
  served: ["paid", "cancelled"],
  paid: ["closed"],
  closed: [],
  cancelled: [],
} as const satisfies Record<Doc<"orders">["status"], readonly Doc<"orders">["status"][]>;

export const submit = mutation({
  args: {
    sessionToken: v.string(),
    items: v.array(cartItemInput),
    customerNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (args.items.length === 0) {
      throw new Error("Order must contain at least one item.");
    }

    const now = Date.now();
    const session = await findActiveSessionByToken(ctx, args.sessionToken, now);

    if (!session) {
      throw new Error("Active table session is required to submit an order.");
    }

    const table = await ctx.db.get(session.tableId);
    if (!table || table.status === "disabled" || table.status === "archived") {
      throw new Error("This table is not accepting orders.");
    }

    const validatedCart = await buildOrderItemSnapshots(ctx, session.storeId, args.items);
    const orderNumber = await generateOrderNumber(ctx, session.storeId, now);
    const orderId = await ctx.db.insert("orders", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      tableId: session.tableId,
      tableSessionId: session._id,
      orderNumber,
      status: "submitted",
      subtotal: validatedCart.subtotal,
      total: validatedCart.subtotal,
      paymentStatus: "unpaid",
      customerNotes: trimOptional(args.customerNotes),
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    for (const snapshot of validatedCart.items) {
      await ctx.db.insert("orderItems", {
        merchantId: session.merchantId,
        storeId: session.storeId,
        orderId,
        tableSessionId: session._id,
        snapshot,
        status: "submitted",
        createdAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch(session._id, {
      lastActivityAt: now,
    });

    await ctx.db.insert("notifications", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      type: "order_created",
      title: "New order",
      body: `Order ${orderNumber} was submitted.`,
      metadata: { orderId, tableId: session.tableId },
      createdAt: now,
    });

    await ctx.db.insert("activityLogs", {
      merchantId: session.merchantId,
      storeId: session.storeId,
      activityType: "order_submitted",
      summary: `Order ${orderNumber} submitted.`,
      metadata: { orderId, tableSessionId: session._id },
      createdAt: now,
    });

    return { orderId, orderNumber };
  },
});

export const listForSession = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await findActiveSessionByToken(ctx, args.sessionToken, Date.now());

    if (!session) {
      return [];
    }

    const orders = await ctx.db
      .query("orders")
      .withIndex("by_session", (q) => q.eq("tableSessionId", session._id))
      .collect();

    return await Promise.all(
      orders
        .sort((left, right) => right.createdAt - left.createdAt)
        .map(async (order) => ({
          ...order,
          items: await ctx.db
            .query("orderItems")
            .withIndex("by_order", (q) => q.eq("orderId", order._id))
            .collect(),
        })),
    );
  },
});

export const listActiveForStore = query({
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
      permission: permissions.kitchenUse,
      storeId: store._id,
    });

    const activeStatuses = ["submitted", "accepted", "preparing", "ready", "served"] as const;
    const orders = [];

    for (const status of activeStatuses) {
      const statusOrders = await ctx.db
        .query("orders")
        .withIndex("by_store_status", (q) => q.eq("storeId", store._id).eq("status", status))
        .collect();
      orders.push(...statusOrders);
    }

    return await Promise.all(
      orders
        .sort((left, right) => left.createdAt - right.createdAt)
        .map(async (order) => ({
          ...order,
          table: await ctx.db.get(order.tableId),
          items: await ctx.db
            .query("orderItems")
            .withIndex("by_order", (q) => q.eq("orderId", order._id))
            .collect(),
        })),
    );
  },
});

export const transition = mutation({
  args: {
    orderId: v.id("orders"),
    status: statusTransitionTargets,
  },
  handler: async (ctx, args) => {
    const order = await ctx.db.get(args.orderId);

    if (!order) {
      throw new Error("Order not found.");
    }

    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: order.merchantId,
      permission: permissions.kitchenUse,
      storeId: order.storeId,
    });

    await transitionOrder(ctx, order, args.status, staffMember.userId);
  },
});

export async function transitionOrder(
  ctx: MutationCtx,
  order: Doc<"orders">,
  nextStatus: Doc<"orders">["status"],
  actorUserId?: Id<"users">,
) {
  if (
    !(allowedTransitions[order.status] as readonly Doc<"orders">["status"][]).includes(nextStatus)
  ) {
    throw new Error(`Order cannot transition from ${order.status} to ${nextStatus}.`);
  }

  const now = Date.now();
  await ctx.db.patch(order._id, {
    status: nextStatus,
    ...(nextStatus === "accepted" ? { acceptedAt: now } : {}),
    ...(nextStatus === "preparing" ? { preparingAt: now } : {}),
    ...(nextStatus === "ready" ? { readyAt: now } : {}),
    ...(nextStatus === "served" ? { servedAt: now } : {}),
    ...(nextStatus === "paid" ? { paidAt: now } : {}),
    ...(nextStatus === "closed" ? { closedAt: now } : {}),
    ...(nextStatus === "cancelled" ? { cancelledAt: now } : {}),
    updatedAt: now,
  });

  const orderItems = await ctx.db
    .query("orderItems")
    .withIndex("by_order", (q) => q.eq("orderId", order._id))
    .collect();

  for (const item of orderItems) {
    await ctx.db.patch(item._id, {
      status: nextStatus,
      updatedAt: now,
    });
  }

  await ctx.db.insert("auditLogs", {
    merchantId: order.merchantId,
    storeId: order.storeId,
    actorUserId,
    action: "status_change",
    resourceType: "orders",
    resourceId: order._id,
    summary: `Order ${order.orderNumber} changed to ${nextStatus}.`,
    createdAt: now,
  });

  await ctx.db.insert("notifications", {
    merchantId: order.merchantId,
    storeId: order.storeId,
    type: notificationTypeForStatus(nextStatus),
    title: `Order ${nextStatus}`,
    body: `Order ${order.orderNumber} is now ${nextStatus}.`,
    metadata: { orderId: order._id },
    createdAt: now,
  });
}

async function generateOrderNumber(ctx: MutationCtx, storeId: Id<"stores">, now: number) {
  const storeOrders = await ctx.db
    .query("orders")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const datePart = new Date(now).toISOString().slice(0, 10).replaceAll("-", "");
  const sequence =
    storeOrders.filter((order) => {
      const orderDatePart = new Date(order.createdAt)
        .toISOString()
        .slice(0, 10)
        .replaceAll("-", "");
      return orderDatePart === datePart;
    }).length + 1;

  return `${datePart}-${sequence.toString().padStart(4, "0")}`;
}

function notificationTypeForStatus(status: Doc<"orders">["status"]) {
  if (status === "accepted") return "order_accepted";
  if (status === "preparing") return "order_preparing";
  if (status === "ready") return "order_ready";
  return "order_created";
}

function trimOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
