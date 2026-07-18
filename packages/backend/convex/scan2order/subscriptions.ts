import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff, requirePlatformAdmin } from "./access";
import { planDefinitions } from "./plans";
import { subscriptionPlan, subscriptionStatus } from "./validators";

import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export const getForMerchant = query({
  args: {
    merchantId: v.id("merchants"),
  },
  handler: async (ctx, args) => {
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.dashboardRead,
    });

    const subscription = await readSubscription(ctx, args.merchantId);
    const usage = await readUsage(ctx, args.merchantId);

    return {
      subscription,
      usage,
      warnings: buildUsageWarnings(subscription, usage),
    };
  },
});

export const updateManualSubscription = mutation({
  args: {
    merchantId: v.id("merchants"),
    plan: subscriptionPlan,
    status: subscriptionStatus,
    additionalTables: v.optional(v.number()),
    additionalBranches: v.optional(v.number()),
    additionalStaff: v.optional(v.number()),
    whiteLabel: v.optional(v.boolean()),
    currentPeriodEndsAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const platformAdmin = await requirePlatformAdmin(ctx);
    const subscription = await readSubscription(ctx, args.merchantId);
    const now = Date.now();
    const plan = planDefinitions[args.plan];

    await ctx.db.patch(subscription._id, {
      plan: args.plan,
      status: args.status,
      limits: plan.limits,
      addOns: {
        additionalTables: args.additionalTables ?? subscription.addOns.additionalTables,
        additionalBranches: args.additionalBranches ?? subscription.addOns.additionalBranches,
        additionalStaff: args.additionalStaff ?? subscription.addOns.additionalStaff,
        whiteLabel: args.whiteLabel ?? subscription.addOns.whiteLabel,
      },
      currentPeriodEndsAt: args.currentPeriodEndsAt,
      manuallyManaged: true,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: args.merchantId,
      actorUserId: platformAdmin.userId,
      action: "subscription_change",
      resourceType: "subscriptions",
      resourceId: subscription._id,
      summary: `Subscription changed to ${args.plan}.`,
      createdAt: now,
    });
  },
});

async function readSubscription(ctx: QueryCtx, merchantId: Id<"merchants">) {
  const subscription = await ctx.db
    .query("subscriptions")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .first();

  if (!subscription) {
    throw new Error("Subscription not found.");
  }

  return subscription;
}

async function readUsage(ctx: QueryCtx, merchantId: Id<"merchants">) {
  const [stores, tables, staffMembers] = await Promise.all([
    ctx.db
      .query("stores")
      .withIndex("by_merchant_status", (q) => q.eq("merchantId", merchantId).eq("status", "active"))
      .collect(),
    ctx.db
      .query("tables")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx.db
      .query("staff")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
  ]);

  return {
    stores: stores.length,
    tables: tables.filter((table) => table.status !== "archived").length,
    staff: staffMembers.filter((staffMember) => staffMember.status !== "disabled").length,
  };
}

function buildUsageWarnings(
  subscription: {
    limits: {
      stores?: number;
      tables?: number;
      staff?: number;
    };
    addOns: {
      additionalTables: number;
      additionalBranches: number;
      additionalStaff: number;
    };
  },
  usage: {
    stores: number;
    tables: number;
    staff: number;
  },
) {
  return [
    buildLimitWarning(
      "stores",
      usage.stores,
      subscription.limits.stores,
      subscription.addOns.additionalBranches,
    ),
    buildLimitWarning(
      "tables",
      usage.tables,
      subscription.limits.tables,
      subscription.addOns.additionalTables,
    ),
    buildLimitWarning(
      "staff",
      usage.staff,
      subscription.limits.staff,
      subscription.addOns.additionalStaff,
    ),
  ].filter((warning): warning is NonNullable<typeof warning> => warning !== null);
}

function buildLimitWarning(
  resource: string,
  current: number,
  baseLimit: number | undefined,
  addOn: number,
) {
  if (baseLimit === undefined) {
    return null;
  }

  const limit = baseLimit + addOn;
  const usageRatio = limit === 0 ? 1 : current / limit;

  if (usageRatio < 0.8) {
    return null;
  }

  return {
    resource,
    current,
    limit,
    level: current >= limit ? "reached" : "near_limit",
  };
}
