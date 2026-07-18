import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { requirePlatformAdmin } from "./access";

export const listMerchants = query({
  args: {
    status: v.optional(v.union(v.literal("active"), v.literal("suspended"), v.literal("archived"))),
  },
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);
    const merchants = args.status
      ? await ctx.db
          .query("merchants")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .collect()
      : await ctx.db.query("merchants").collect();

    return await Promise.all(
      merchants
        .sort((left, right) => right.createdAt - left.createdAt)
        .map(async (merchant) => ({
          merchant,
          subscription: await ctx.db
            .query("subscriptions")
            .withIndex("by_merchant", (q) => q.eq("merchantId", merchant._id))
            .first(),
          activeStoreCount: (
            await ctx.db
              .query("stores")
              .withIndex("by_merchant_status", (q) =>
                q.eq("merchantId", merchant._id).eq("status", "active"),
              )
              .collect()
          ).length,
        })),
    );
  },
});

export const getMerchantDetails = query({
  args: {
    merchantId: v.id("merchants"),
  },
  handler: async (ctx, args) => {
    await requirePlatformAdmin(ctx);
    const merchant = await ctx.db.get(args.merchantId);

    if (!merchant) {
      return null;
    }

    const [stores, staff, subscription, recentActivity] = await Promise.all([
      ctx.db
        .query("stores")
        .withIndex("by_merchant", (q) => q.eq("merchantId", merchant._id))
        .collect(),
      ctx.db
        .query("staff")
        .withIndex("by_merchant", (q) => q.eq("merchantId", merchant._id))
        .collect(),
      ctx.db
        .query("subscriptions")
        .withIndex("by_merchant", (q) => q.eq("merchantId", merchant._id))
        .first(),
      ctx.db
        .query("activityLogs")
        .withIndex("by_merchant", (q) => q.eq("merchantId", merchant._id))
        .collect(),
    ]);

    return {
      merchant,
      stores,
      activeStores: stores.filter((store) => store.status === "active"),
      staff,
      subscription,
      recentActivity: recentActivity
        .sort((left, right) => right.createdAt - left.createdAt)
        .slice(0, 25),
    };
  },
});

export const analytics = query({
  args: {},
  handler: async (ctx) => {
    await requirePlatformAdmin(ctx);
    const [merchants, stores, subscriptions, orders] = await Promise.all([
      ctx.db.query("merchants").collect(),
      ctx.db.query("stores").collect(),
      ctx.db.query("subscriptions").collect(),
      ctx.db.query("orders").collect(),
    ]);
    const paidOrders = orders.filter(
      (order) =>
        order.paymentStatus === "paid" || order.status === "paid" || order.status === "closed",
    );
    const mrr = subscriptions
      .filter(
        (subscription) => subscription.status === "active" || subscription.status === "trialing",
      )
      .reduce((sum, subscription) => {
        if (subscription.plan === "starter") return sum + 499;
        if (subscription.plan === "growth") return sum + 999;
        return sum;
      }, 0);

    return {
      activeMerchants: merchants.filter((merchant) => merchant.status === "active").length,
      activeStores: stores.filter((store) => store.status === "active").length,
      totalOrders: orders.length,
      paidOrderRevenue: {
        amount: paidOrders.reduce((sum, order) => sum + order.total.amount, 0),
        currency: "PHP" as const,
      },
      mrr: {
        amount: mrr,
        currency: "PHP" as const,
      },
      arr: {
        amount: mrr * 12,
        currency: "PHP" as const,
      },
    };
  },
});

export const addSupportNote = mutation({
  args: {
    merchantId: v.id("merchants"),
    note: v.string(),
  },
  handler: async (ctx, args) => {
    const platformAdmin = await requirePlatformAdmin(ctx);
    const merchant = await ctx.db.get(args.merchantId);

    if (!merchant) {
      throw new Error("Merchant not found.");
    }

    const now = Date.now();
    await ctx.db.insert("activityLogs", {
      merchantId: merchant._id,
      actorUserId: platformAdmin.userId,
      activityType: "support_note",
      summary: args.note.trim(),
      createdAt: now,
    });
    await ctx.db.insert("auditLogs", {
      merchantId: merchant._id,
      actorUserId: platformAdmin.userId,
      action: "create",
      resourceType: "support_notes",
      summary: "Platform support note added.",
      createdAt: now,
    });
  },
});
