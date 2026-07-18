import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff, requireUserId } from "./access";
import { staffRole } from "./validators";

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export const list = query({
  args: {
    merchantId: v.id("merchants"),
    includeDisabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.staffManage,
    });

    const staffMembers = await ctx.db
      .query("staff")
      .withIndex("by_merchant", (q) => q.eq("merchantId", args.merchantId))
      .collect();

    return staffMembers.filter(
      (staffMember) => args.includeDisabled || staffMember.status !== "disabled",
    );
  },
});

export const invite = mutation({
  args: {
    merchantId: v.id("merchants"),
    email: v.string(),
    name: v.optional(v.string()),
    role: staffRole,
    storeIds: v.array(v.id("stores")),
  },
  handler: async (ctx, args) => {
    const actorUserId = await requireUserId(ctx);
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.staffManage,
    });

    if (args.role === "owner" || args.role === "platform_admin") {
      throw new Error("This role cannot be invited through merchant staff management.");
    }

    await ensureStoresBelongToMerchant(ctx, args.merchantId, args.storeIds);
    await ensureStaffLimitAvailable(ctx, args.merchantId);

    const email = args.email.trim().toLowerCase();
    const existingStaff = await ctx.db
      .query("staff")
      .withIndex("by_email", (q) => q.eq("email", email))
      .filter((q) => q.eq(q.field("merchantId"), args.merchantId))
      .filter((q) => q.neq(q.field("status"), "disabled"))
      .first();

    if (existingStaff) {
      throw new Error("This email is already on the staff list.");
    }

    const now = Date.now();
    const staffId = await ctx.db.insert("staff", {
      merchantId: args.merchantId,
      email,
      name: args.name?.trim(),
      role: args.role,
      storeIds: args.storeIds,
      status: "invited",
      invitedByUserId: actorUserId,
      invitedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      merchantId: args.merchantId,
      actorUserId,
      activityType: "staff_invited",
      summary: `Staff invitation created for ${email}.`,
      metadata: { staffId, role: args.role, storeIds: args.storeIds },
      createdAt: now,
    });

    return staffId;
  },
});

export const update = mutation({
  args: {
    staffId: v.id("staff"),
    name: v.optional(v.string()),
    role: v.optional(staffRole),
    storeIds: v.optional(v.array(v.id("stores"))),
    status: v.optional(v.union(v.literal("invited"), v.literal("active"), v.literal("disabled"))),
  },
  handler: async (ctx, args) => {
    await updateStaffRecord(ctx, args);
  },
});

export const disable = mutation({
  args: {
    staffId: v.id("staff"),
  },
  handler: async (ctx, args) => {
    await updateStaffRecord(ctx, {
      staffId: args.staffId,
      status: "disabled",
    });
  },
});

async function updateStaffRecord(
  ctx: MutationCtx,
  args: {
    staffId: Id<"staff">;
    name?: string;
    role?: "owner" | "manager" | "cashier" | "kitchen" | "platform_admin";
    storeIds?: Id<"stores">[];
    status?: "invited" | "active" | "disabled";
  },
) {
  const actorUserId = await requireUserId(ctx);
  const staffMember = await ctx.db.get(args.staffId);

  if (!staffMember) {
    throw new Error("Staff member not found.");
  }

  await requireMerchantStaff(ctx, {
    merchantId: staffMember.merchantId,
    permission: permissions.staffManage,
  });

  if (staffMember.role === "owner" && args.role && args.role !== "owner") {
    throw new Error("Owner role cannot be changed here.");
  }

  if (args.role === "platform_admin") {
    throw new Error("Platform administrator role cannot be assigned here.");
  }

  if (args.status === "disabled" && staffMember.userId === actorUserId) {
    throw new Error("You cannot disable your own staff access.");
  }

  if (args.storeIds) {
    await ensureStoresBelongToMerchant(ctx, staffMember.merchantId, args.storeIds);
  }

  const now = Date.now();
  await ctx.db.patch(staffMember._id, {
    ...(args.name !== undefined ? { name: args.name.trim() } : {}),
    ...(args.role !== undefined ? { role: args.role } : {}),
    ...(args.storeIds !== undefined ? { storeIds: args.storeIds } : {}),
    ...(args.status !== undefined
      ? {
          status: args.status,
          disabledAt: args.status === "disabled" ? now : undefined,
          acceptedAt:
            args.status === "active" && !staffMember.acceptedAt ? now : staffMember.acceptedAt,
        }
      : {}),
    updatedAt: now,
  });

  await ctx.db.insert("activityLogs", {
    merchantId: staffMember.merchantId,
    actorUserId,
    activityType: "staff_updated",
    summary: `Staff record for ${staffMember.email} updated.`,
    metadata: { staffId: staffMember._id },
    createdAt: now,
  });
}

async function ensureStoresBelongToMerchant(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeIds: Id<"stores">[],
) {
  for (const storeId of storeIds) {
    const store = await ctx.db.get(storeId);

    if (!store || store.merchantId !== merchantId || store.status !== "active") {
      throw new Error("Store access must reference active stores in this merchant.");
    }
  }
}

async function ensureStaffLimitAvailable(ctx: MutationCtx, merchantId: Id<"merchants">) {
  const subscription = await ctx.db
    .query("subscriptions")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .first();

  if (!subscription) {
    throw new Error("Subscription is required before inviting staff.");
  }

  const staffMembers = await ctx.db
    .query("staff")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .collect();

  const baseLimit = subscription.limits.staff;
  const effectiveLimit =
    baseLimit === undefined ? undefined : baseLimit + subscription.addOns.additionalStaff;
  const activeStaffCount = staffMembers.filter(
    (staffMember) => staffMember.status !== "disabled",
  ).length;

  if (effectiveLimit !== undefined && activeStaffCount >= effectiveLimit) {
    throw new Error("Staff limit reached for this subscription.");
  }
}
