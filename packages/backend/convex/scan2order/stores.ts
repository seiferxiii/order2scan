import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";
import { defaultBusinessHours, normalizeSlug, trimOptional } from "./utils";
import { businessHoursDay, imageRef } from "./validators";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const list = query({
  args: {
    merchantId: v.id("merchants"),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.dashboardRead,
    });

    const stores = args.includeArchived
      ? await ctx.db
          .query("stores")
          .withIndex("by_merchant", (q) => q.eq("merchantId", args.merchantId))
          .collect()
      : await ctx.db
          .query("stores")
          .withIndex("by_merchant_status", (q) =>
            q.eq("merchantId", args.merchantId).eq("status", "active"),
          )
          .collect();

    const allowedStores =
      staffMember.role === "owner" || staffMember.role === "platform_admin"
        ? stores
        : stores.filter((store) => staffMember.storeIds.some((storeId) => storeId === store._id));

    return await Promise.all(allowedStores.map((store) => resolveStoreLogo(ctx, store)));
  },
});

export const get = query({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await ctx.db.get(args.storeId);

    if (!store || store.status === "archived") {
      return null;
    }

    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.dashboardRead,
      storeId: store._id,
    });

    return await resolveStoreLogo(ctx, store);
  },
});

export const generateLogoUploadUrl = mutation({
  args: {
    merchantId: v.id("merchants"),
  },
  handler: async (ctx, args) => {
    await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.storesManage,
    });

    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    merchantId: v.id("merchants"),
    name: v.string(),
    slug: v.string(),
    logo: v.optional(imageRef),
    address: v.optional(v.string()),
    contactNumber: v.optional(v.string()),
    businessHours: v.optional(v.array(businessHoursDay)),
  },
  handler: async (ctx, args) => {
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: args.merchantId,
      permission: permissions.storesManage,
    });

    const merchant = await ctx.db.get(args.merchantId);
    if (!merchant || merchant.status !== "active") {
      throw new Error("Active merchant is required.");
    }

    await ensureStoreLimitAvailable(ctx, args.merchantId);

    const now = Date.now();
    const slug = normalizeSlug(args.slug);
    await ensureStoreSlugAvailable(ctx, slug);

    const storeId = await ctx.db.insert("stores", {
      merchantId: args.merchantId,
      name: args.name.trim(),
      slug,
      logo: args.logo,
      address: trimOptional(args.address),
      contactNumber: trimOptional(args.contactNumber),
      businessHours: args.businessHours ?? [...defaultBusinessHours],
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: args.merchantId,
      storeId,
      actorUserId: staffMember.userId,
      action: "create",
      resourceType: "stores",
      resourceId: storeId,
      summary: `Store "${args.name.trim()}" created.`,
      createdAt: now,
    });

    return storeId;
  },
});

export const update = mutation({
  args: {
    storeId: v.id("stores"),
    name: v.optional(v.string()),
    slug: v.optional(v.string()),
    logo: v.optional(imageRef),
    address: v.optional(v.string()),
    contactNumber: v.optional(v.string()),
    businessHours: v.optional(v.array(businessHoursDay)),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.storesManage,
      storeId: store._id,
    });

    const patch: Partial<Doc<"stores">> = {
      updatedAt: Date.now(),
    };

    if (args.name !== undefined) {
      patch.name = args.name.trim();
    }

    if (args.slug !== undefined) {
      const slug = normalizeSlug(args.slug);
      if (slug !== store.slug) {
        await ensureStoreSlugAvailable(ctx, slug);
      }
      patch.slug = slug;
    }

    if (args.logo !== undefined) {
      patch.logo = args.logo;
    }

    if (args.address !== undefined) {
      patch.address = trimOptional(args.address);
    }

    if (args.contactNumber !== undefined) {
      patch.contactNumber = trimOptional(args.contactNumber);
    }

    if (args.businessHours !== undefined) {
      patch.businessHours = args.businessHours;
    }

    await ctx.db.patch(store._id, patch);

    await ctx.db.insert("auditLogs", {
      merchantId: store.merchantId,
      storeId: store._id,
      actorUserId: staffMember.userId,
      action: "update",
      resourceType: "stores",
      resourceId: store._id,
      summary: `Store "${patch.name ?? store.name}" updated.`,
      createdAt: Date.now(),
    });
  },
});

export const archive = mutation({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.storesManage,
      storeId: store._id,
    });

    const now = Date.now();
    await ctx.db.patch(store._id, {
      status: "archived",
      archivedAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: store.merchantId,
      storeId: store._id,
      actorUserId: staffMember.userId,
      action: "archive",
      resourceType: "stores",
      resourceId: store._id,
      summary: `Store "${store.name}" archived.`,
      createdAt: now,
    });
  },
});

async function requireActiveStore(ctx: MutationCtx, storeId: Id<"stores">) {
  const store = await ctx.db.get(storeId);

  if (!store || store.status !== "active") {
    throw new Error("Active store not found.");
  }

  return store;
}

async function ensureStoreSlugAvailable(ctx: MutationCtx, slug: string) {
  const existingStore = await ctx.db
    .query("stores")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .first();

  if (existingStore) {
    throw new Error("Store slug is already taken.");
  }
}

async function ensureStoreLimitAvailable(ctx: MutationCtx, merchantId: Id<"merchants">) {
  const subscription = await ctx.db
    .query("subscriptions")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .first();

  if (!subscription) {
    throw new Error("Subscription is required before creating stores.");
  }

  const activeStores = await ctx.db
    .query("stores")
    .withIndex("by_merchant_status", (q) => q.eq("merchantId", merchantId).eq("status", "active"))
    .collect();

  const baseLimit = subscription.limits.stores;
  const effectiveLimit =
    baseLimit === undefined ? undefined : baseLimit + subscription.addOns.additionalBranches;

  if (effectiveLimit !== undefined && activeStores.length >= effectiveLimit) {
    throw new Error("Store limit reached for this subscription.");
  }
}

async function resolveStoreLogo(ctx: QueryCtx, store: Doc<"stores">) {
  if (!store.logo?.storageId) {
    return store;
  }

  const url = await ctx.storage.getUrl(store.logo.storageId);

  return {
    ...store,
    logo: {
      ...store.logo,
      url: url ?? store.logo.url,
    },
  };
}
