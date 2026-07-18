import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import {
  canAccessStore,
  canAssignStores,
  canManageStaffRole,
  permissions,
  requireMerchantStaff,
  requireUserId,
} from "./access";
import { hashSessionToken } from "./sessions";
import { staffRole } from "./validators";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const inviteTokenTtlMs = 7 * 24 * 60 * 60 * 1000;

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
    const actor = await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.staffManage,
    });

    if (!canManageStaffRole(actor, args.role)) {
      throw new Error("You cannot invite staff with that role.");
    }

    await ensureStoresBelongToMerchant(ctx, args.merchantId, args.storeIds);
    ensureActorCanAssignStores(actor, args.storeIds);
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
    const inviteToken = generateInviteToken();
    const staffId = await ctx.db.insert("staff", {
      merchantId: args.merchantId,
      email,
      name: args.name?.trim(),
      role: args.role,
      storeIds: args.storeIds,
      status: "invited",
      invitedByUserId: actorUserId,
      invitedAt: now,
      inviteTokenHash: await hashSessionToken(inviteToken),
      inviteExpiresAt: now + inviteTokenTtlMs,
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

    return { staffId, inviteToken };
  },
});

export const resolveInvite = query({
  args: {
    inviteToken: v.string(),
  },
  handler: async (ctx, args) => {
    const staffMember = await findInvitedStaffByToken(ctx, args.inviteToken, Date.now());

    if (!staffMember) {
      return null;
    }

    const [merchant, stores] = await Promise.all([
      ctx.db.get(staffMember.merchantId),
      Promise.all(staffMember.storeIds.map((storeId) => ctx.db.get(storeId))),
    ]);

    if (!merchant || merchant.status !== "active") {
      return null;
    }

    return {
      email: staffMember.email,
      name: staffMember.name,
      role: staffMember.role,
      merchant: {
        name: merchant.name,
        slug: merchant.slug,
      },
      stores: stores
        .filter((store): store is NonNullable<typeof store> => Boolean(store))
        .map((store) => ({
          name: store.name,
          slug: store.slug,
        })),
      expiresAt: staffMember.inviteExpiresAt,
    };
  },
});

export const acceptInvite = mutation({
  args: {
    inviteToken: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const now = Date.now();
    const staffMember = await findInvitedStaffByToken(ctx, args.inviteToken, now);

    if (!staffMember) {
      throw new Error("Staff invitation is invalid or expired.");
    }

    const existingUserStaff = await ctx.db
      .query("staff")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("merchantId"), staffMember.merchantId))
      .filter((q) => q.neq(q.field("status"), "disabled"))
      .first();

    if (existingUserStaff && existingUserStaff._id !== staffMember._id) {
      throw new Error("This account already has access to this merchant.");
    }

    await ctx.db.patch(staffMember._id, {
      userId,
      name: args.name?.trim() || staffMember.name,
      status: "active",
      acceptedAt: now,
      inviteTokenHash: undefined,
      inviteExpiresAt: undefined,
      updatedAt: now,
    });

    await ctx.db.insert("activityLogs", {
      merchantId: staffMember.merchantId,
      actorUserId: userId,
      activityType: "staff_invite_accepted",
      summary: `Staff invitation accepted for ${staffMember.email}.`,
      metadata: { staffId: staffMember._id, role: staffMember.role },
      createdAt: now,
    });

    return {
      merchantId: staffMember.merchantId,
      role: staffMember.role,
    };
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

  const actor = await requireMerchantStaff(ctx, {
    merchantId: staffMember.merchantId,
    permission: permissions.staffManage,
  });

  const nextRole = args.role ?? staffMember.role;

  if (!canManageStaffRole(actor, staffMember.role) || !canManageStaffRole(actor, nextRole)) {
    throw new Error("You cannot manage staff with that role.");
  }

  if (
    actor.role === "manager" &&
    !staffMember.storeIds.some((storeId) => canAccessStore(actor, storeId))
  ) {
    throw new Error("You can only manage staff assigned to your stores.");
  }

  if (staffMember.role === "owner" && args.status === "disabled") {
    throw new Error("Owner access cannot be disabled through staff management.");
  }

  if (args.status === "disabled" && staffMember.userId === actorUserId) {
    throw new Error("You cannot disable your own staff access.");
  }

  if (args.status === "active" && !staffMember.userId) {
    throw new Error("Invited staff must accept their invite before becoming active.");
  }

  if (args.storeIds) {
    await ensureStoresBelongToMerchant(ctx, staffMember.merchantId, args.storeIds);
    ensureActorCanAssignStores(actor, args.storeIds);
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

async function findInvitedStaffByToken(
  ctx: MutationCtx | QueryCtx,
  inviteToken: string,
  now: number,
) {
  const inviteTokenHash = await hashSessionToken(inviteToken);
  const staffMember = await ctx.db
    .query("staff")
    .filter((q) => q.eq(q.field("inviteTokenHash"), inviteTokenHash))
    .first();

  if (
    !staffMember ||
    staffMember.status !== "invited" ||
    staffMember.inviteExpiresAt === undefined ||
    staffMember.inviteExpiresAt <= now
  ) {
    return null;
  }

  return staffMember;
}

function generateInviteToken() {
  return `${crypto.randomUUID().replaceAll("-", "")}${crypto.randomUUID().replaceAll("-", "")}`;
}

function ensureActorCanAssignStores(actor: Doc<"staff">, storeIds: Id<"stores">[]) {
  if (actor.role === "owner" || actor.role === "platform_admin") {
    return;
  }

  if (!canAssignStores(actor, storeIds)) {
    throw new Error("You can only assign staff to stores you can access.");
  }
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
