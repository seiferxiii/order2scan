import { v } from "convex/values";

import { query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";

import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export const merchantOverview = query({
  args: {
    merchantId: v.id("merchants"),
    storeId: v.optional(v.id("stores")),
  },
  handler: async (ctx, args) => {
    const storeIds = await getAccessibleStoreIds(ctx, args);
    const now = Date.now();
    const todayStart = startOfDay(now);
    const last30Days = now - 30 * 24 * 60 * 60 * 1000;
    const [orders, tables, subscription] = await Promise.all([
      readOrdersForStores(ctx, storeIds),
      readTablesForStores(ctx, storeIds),
      ctx.db
        .query("subscriptions")
        .withIndex("by_merchant", (q) => q.eq("merchantId", args.merchantId))
        .first(),
    ]);

    const todaysOrders = orders.filter(
      (order) => order.createdAt >= todayStart && order.status !== "cancelled",
    );
    const paidToday = todaysOrders.filter(
      (order) =>
        order.paymentStatus === "paid" || order.status === "paid" || order.status === "closed",
    );
    const activeOrders = orders.filter((order) =>
      ["submitted", "accepted", "preparing", "ready"].includes(order.status),
    );
    const revenueTrendOrders = orders.filter(
      (order) =>
        order.createdAt >= last30Days &&
        order.status !== "cancelled" &&
        (order.paymentStatus === "paid" || order.status === "paid" || order.status === "closed"),
    );

    return {
      todaysSales: asPhp(paidToday.reduce((sum, order) => sum + order.total.amount, 0)),
      activeOrders: activeOrders.length,
      activeTables: tables.filter(
        (table) => table.status === "occupied" || table.status === "pending_payment",
      ).length,
      popularItems: await buildPopularItems(ctx, paidToday),
      subscriptionStatus: subscription
        ? {
            plan: subscription.plan,
            status: subscription.status,
            trialEndsAt: subscription.trialEndsAt,
            currentPeriodEndsAt: subscription.currentPeriodEndsAt,
          }
        : null,
      revenueTrends: groupRevenueByDay(revenueTrendOrders),
      setupState: {
        hasStores: storeIds.length > 0,
        hasTables: tables.length > 0,
        hasOrders: orders.length > 0,
      },
    };
  },
});

async function getAccessibleStoreIds(
  ctx: QueryCtx,
  args: {
    merchantId: Id<"merchants">;
    storeId?: Id<"stores">;
  },
) {
  if (args.storeId) {
    const store = await ctx.db.get(args.storeId);
    if (!store || store.merchantId !== args.merchantId || store.status !== "active") {
      throw new Error("Active store not found for this merchant.");
    }
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.dashboardRead,
      storeId: store._id,
    });
    return [store._id];
  }

  const staffMember = await requireMerchantStaff(ctx, {
    merchantId: args.merchantId,
    permission: permissions.dashboardRead,
  });

  if (staffMember.role !== "owner" && staffMember.role !== "platform_admin") {
    return staffMember.storeIds;
  }

  const stores = await ctx.db
    .query("stores")
    .withIndex("by_merchant_status", (q) =>
      q.eq("merchantId", args.merchantId).eq("status", "active"),
    )
    .collect();
  return stores.map((store) => store._id);
}

async function readOrdersForStores(ctx: QueryCtx, storeIds: Id<"stores">[]) {
  const orders: Doc<"orders">[] = [];

  for (const storeId of storeIds) {
    const storeOrders = await ctx.db
      .query("orders")
      .withIndex("by_store", (q) => q.eq("storeId", storeId))
      .collect();
    orders.push(...storeOrders);
  }

  return orders;
}

async function readTablesForStores(ctx: QueryCtx, storeIds: Id<"stores">[]) {
  const tables: Doc<"tables">[] = [];

  for (const storeId of storeIds) {
    const storeTables = await ctx.db
      .query("tables")
      .withIndex("by_store", (q) => q.eq("storeId", storeId))
      .collect();
    tables.push(...storeTables);
  }

  return tables.filter((table) => table.status !== "archived");
}

async function buildPopularItems(ctx: QueryCtx, orders: Doc<"orders">[]) {
  const items = new Map<string, { name: string; quantity: number }>();

  for (const order of orders) {
    const orderItems = await ctx.db
      .query("orderItems")
      .withIndex("by_order", (q) => q.eq("orderId", order._id))
      .collect();

    for (const orderItem of orderItems) {
      const key = orderItem.snapshot.menuItemId ?? orderItem.snapshot.name;
      const existing = items.get(key) ?? { name: orderItem.snapshot.name, quantity: 0 };
      existing.quantity += orderItem.snapshot.quantity;
      items.set(key, existing);
    }
  }

  return Array.from(items.values())
    .sort((left, right) => right.quantity - left.quantity)
    .slice(0, 5);
}

function groupRevenueByDay(orders: Doc<"orders">[]) {
  const groups = new Map<string, number>();

  for (const order of orders) {
    const key = new Date(order.createdAt).toISOString().slice(0, 10);
    groups.set(key, (groups.get(key) ?? 0) + order.total.amount);
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, amount]) => ({ date, sales: asPhp(amount) }));
}

function startOfDay(timestamp: number) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function asPhp(amount: number) {
  return {
    amount,
    currency: "PHP" as const,
  };
}
