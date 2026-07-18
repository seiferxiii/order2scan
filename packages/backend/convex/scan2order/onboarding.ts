import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireUserId, rolePermissions } from "./access";
import { planDefinitions } from "./plans";

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const slugValidator = v.string();

const defaultBusinessHours = [
  { day: "monday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "tuesday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "wednesday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "thursday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "friday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "saturday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "sunday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
] as const;

const merchantRoles = ["owner", "manager", "cashier", "kitchen"] as const;

export const getMyMerchantAccess = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);

    return await ctx.db
      .query("staff")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();
  },
});

export const createMerchant = mutation({
  args: {
    merchantName: v.string(),
    merchantSlug: slugValidator,
    ownerName: v.optional(v.string()),
    contactEmail: v.string(),
    contactNumber: v.optional(v.string()),
    storeName: v.string(),
    storeSlug: slugValidator,
    storeAddress: v.optional(v.string()),
    storeContactNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const now = Date.now();
    const merchantSlug = normalizeSlug(args.merchantSlug);
    const storeSlug = normalizeSlug(args.storeSlug);

    await ensureSlugAvailable(ctx, merchantSlug, storeSlug);

    const existingOwnerMerchant = await ctx.db
      .query("merchants")
      .withIndex("by_owner", (q) => q.eq("ownerUserId", userId))
      .filter((q) => q.neq(q.field("status"), "archived"))
      .first();

    if (existingOwnerMerchant) {
      throw new Error("This account already owns a merchant.");
    }

    const merchantId = await ctx.db.insert("merchants", {
      name: args.merchantName.trim(),
      slug: merchantSlug,
      ownerUserId: userId,
      contactEmail: args.contactEmail.trim().toLowerCase(),
      contactNumber: args.contactNumber?.trim(),
      status: "active",
      timezone: "Asia/Manila",
      currency: "PHP",
      createdAt: now,
      updatedAt: now,
    });

    const storeId = await ctx.db.insert("stores", {
      merchantId,
      name: args.storeName.trim(),
      slug: storeSlug,
      address: args.storeAddress?.trim(),
      contactNumber: args.storeContactNumber?.trim() ?? args.contactNumber?.trim(),
      businessHours: [...defaultBusinessHours],
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("staff", {
      merchantId,
      userId,
      email: args.contactEmail.trim().toLowerCase(),
      name: args.ownerName?.trim(),
      role: "owner",
      storeIds: [storeId],
      status: "active",
      acceptedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    await createDefaultRolesAndPermissions(ctx, merchantId, now);
    await createDefaultSubscription(ctx, merchantId, now);
    await createDefaultSettings(ctx, merchantId, storeId, now);

    await ctx.db.insert("activityLogs", {
      merchantId,
      storeId,
      actorUserId: userId,
      activityType: "merchant_onboarded",
      summary: "Merchant and first store created.",
      createdAt: now,
    });

    return { merchantId, storeId };
  },
});

async function ensureSlugAvailable(ctx: MutationCtx, merchantSlug: string, storeSlug: string) {
  const existingMerchant = await ctx.db
    .query("merchants")
    .withIndex("by_slug", (q) => q.eq("slug", merchantSlug))
    .first();

  if (existingMerchant) {
    throw new Error("Merchant slug is already taken.");
  }

  const existingStore = await ctx.db
    .query("stores")
    .withIndex("by_slug", (q) => q.eq("slug", storeSlug))
    .first();

  if (existingStore) {
    throw new Error("Store slug is already taken.");
  }
}

async function createDefaultRolesAndPermissions(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  now: number,
) {
  for (const role of merchantRoles) {
    const roleId = await ctx.db.insert("roles", {
      merchantId,
      key: role,
      name: toTitleCase(role),
      isSystem: true,
      createdAt: now,
      updatedAt: now,
    });

    for (const permission of rolePermissions[role]) {
      await ctx.db.insert("permissions", {
        roleId,
        key: permission,
        allowed: true,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  await ctx.db.insert("auditLogs", {
    merchantId,
    action: "create",
    resourceType: "roles",
    summary: "Default merchant roles and permissions created.",
    metadata: { permissions: Object.values(permissions) },
    createdAt: now,
  });
}

async function createDefaultSubscription(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  now: number,
) {
  const trial = planDefinitions.free_trial;

  await ctx.db.insert("subscriptions", {
    merchantId,
    plan: "free_trial",
    status: "trialing",
    limits: trial.limits,
    addOns: {
      additionalTables: 0,
      additionalBranches: 0,
      additionalStaff: 0,
      whiteLabel: false,
    },
    trialStartedAt: now,
    trialEndsAt: now + trial.trialDays * 24 * 60 * 60 * 1000,
    manuallyManaged: true,
    createdAt: now,
    updatedAt: now,
  });
}

async function createDefaultSettings(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  now: number,
) {
  await ctx.db.insert("settings", {
    merchantId,
    timezone: "Asia/Manila",
    currency: "PHP",
    orderNumberPrefix: "S2O",
    receipt: {
      showVat: false,
      showServiceCharge: false,
    },
    sessionTimeoutMinutes: 180,
    createdAt: now,
    updatedAt: now,
  });

  await ctx.db.insert("settings", {
    merchantId,
    storeId,
    timezone: "Asia/Manila",
    currency: "PHP",
    orderNumberPrefix: "S2O",
    receipt: {
      showVat: false,
      showServiceCharge: false,
    },
    sessionTimeoutMinutes: 180,
    createdAt: now,
    updatedAt: now,
  });
}

function normalizeSlug(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (slug.length < 3) {
    throw new Error("Slug must contain at least 3 letters or numbers.");
  }

  return slug;
}

function toTitleCase(value: string) {
  return value
    .split("_")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}
