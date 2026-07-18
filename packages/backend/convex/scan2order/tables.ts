import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";
import { normalizeSlug } from "./utils";

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const customerBaseUrl = "https://scan2order-mvp.seiferxiii.chatgpt.site";

export const list = query({
  args: {
    storeId: v.id("stores"),
    includeArchived: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const store = await ctx.db.get(args.storeId);

    if (!store || store.status === "archived") {
      return [];
    }

    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.dashboardRead,
      storeId: store._id,
    });

    const tables = await ctx.db
      .query("tables")
      .withIndex("by_store", (q) => q.eq("storeId", store._id))
      .collect();

    return tables
      .filter((table) => args.includeArchived || table.status !== "archived")
      .sort(
        (left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name),
      );
  },
});

export const create = mutation({
  args: {
    storeId: v.id("stores"),
    name: v.string(),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.tablesManage,
      storeId: store._id,
    });

    await ensureTableLimitAvailable(ctx, store.merchantId);

    const now = Date.now();
    const token = await generateUniqueTableToken(ctx);
    const qrUrl = buildQrUrl(store.slug, token);
    const tableId = await ctx.db.insert("tables", {
      merchantId: store.merchantId,
      storeId: store._id,
      name: args.name.trim(),
      token,
      qrUrl,
      status: "available",
      sortOrder: args.sortOrder ?? now,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: store.merchantId,
      storeId: store._id,
      actorUserId: staffMember.userId,
      action: "create",
      resourceType: "tables",
      resourceId: tableId,
      summary: `Table "${args.name.trim()}" created.`,
      createdAt: now,
    });

    return { tableId, qrUrl };
  },
});

export const update = mutation({
  args: {
    tableId: v.id("tables"),
    name: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const table = await requireTable(ctx, args.tableId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: table.merchantId,
      permission: permissions.tablesManage,
      storeId: table.storeId,
    });

    if (table.status === "archived") {
      throw new Error("Archived tables cannot be updated.");
    }

    const patch = {
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      updatedAt: Date.now(),
    };

    await ctx.db.patch(table._id, patch);

    await ctx.db.insert("auditLogs", {
      merchantId: table.merchantId,
      storeId: table.storeId,
      actorUserId: staffMember.userId,
      action: "update",
      resourceType: "tables",
      resourceId: table._id,
      summary: `Table "${patch.name ?? table.name}" updated.`,
      createdAt: Date.now(),
    });
  },
});

export const disable = mutation({
  args: {
    tableId: v.id("tables"),
  },
  handler: async (ctx, args) => {
    await setOperationalStatus(ctx, args.tableId, "disabled");
  },
});

export const markAvailable = mutation({
  args: {
    tableId: v.id("tables"),
  },
  handler: async (ctx, args) => {
    await setOperationalStatus(ctx, args.tableId, "available");
  },
});

export const archive = mutation({
  args: {
    tableId: v.id("tables"),
  },
  handler: async (ctx, args) => {
    const table = await requireTable(ctx, args.tableId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: table.merchantId,
      permission: permissions.tablesManage,
      storeId: table.storeId,
    });

    const now = Date.now();
    await ctx.db.patch(table._id, {
      status: "archived",
      archivedAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: table.merchantId,
      storeId: table.storeId,
      actorUserId: staffMember.userId,
      action: "archive",
      resourceType: "tables",
      resourceId: table._id,
      summary: `Table "${table.name}" archived.`,
      createdAt: now,
    });
  },
});

export const regenerateQr = mutation({
  args: {
    tableId: v.id("tables"),
  },
  handler: async (ctx, args) => {
    const table = await requireTable(ctx, args.tableId);
    const store = await requireActiveStore(ctx, table.storeId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: table.merchantId,
      permission: permissions.tablesManage,
      storeId: table.storeId,
    });

    if (table.status === "archived") {
      throw new Error("Archived tables cannot regenerate QR codes.");
    }

    const now = Date.now();
    const token = await generateUniqueTableToken(ctx);
    const qrUrl = buildQrUrl(store.slug, token);

    await ctx.db.patch(table._id, {
      token,
      qrUrl,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      merchantId: table.merchantId,
      storeId: table.storeId,
      actorUserId: staffMember.userId,
      action: "update",
      resourceType: "tables",
      resourceId: table._id,
      summary: `QR token regenerated for table "${table.name}".`,
      createdAt: now,
    });

    return { qrUrl };
  },
});

async function setOperationalStatus(
  ctx: MutationCtx,
  tableId: Id<"tables">,
  status: "available" | "disabled",
) {
  const table = await requireTable(ctx, tableId);
  const staffMember = await requireMerchantStaff(ctx, {
    merchantId: table.merchantId,
    permission: permissions.tablesManage,
    storeId: table.storeId,
  });

  if (table.status === "archived") {
    throw new Error("Archived tables cannot change status.");
  }

  const now = Date.now();
  await ctx.db.patch(table._id, {
    status,
    updatedAt: now,
  });

  await ctx.db.insert("auditLogs", {
    merchantId: table.merchantId,
    storeId: table.storeId,
    actorUserId: staffMember.userId,
    action: "status_change",
    resourceType: "tables",
    resourceId: table._id,
    summary: `Table "${table.name}" marked ${status}.`,
    createdAt: now,
  });
}

async function requireActiveStore(ctx: MutationCtx, storeId: Id<"stores">) {
  const store = await ctx.db.get(storeId);

  if (!store || store.status !== "active") {
    throw new Error("Active store not found.");
  }

  return store;
}

async function requireTable(ctx: MutationCtx, tableId: Id<"tables">) {
  const table = await ctx.db.get(tableId);

  if (!table) {
    throw new Error("Table not found.");
  }

  return table;
}

async function ensureTableLimitAvailable(ctx: MutationCtx, merchantId: Id<"merchants">) {
  const subscription = await ctx.db
    .query("subscriptions")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .first();

  if (!subscription) {
    throw new Error("Subscription is required before creating tables.");
  }

  const activeTables = await ctx.db
    .query("tables")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .collect();

  const baseLimit = subscription.limits.tables;
  const effectiveLimit =
    baseLimit === undefined ? undefined : baseLimit + subscription.addOns.additionalTables;
  const activeTableCount = activeTables.filter((table) => table.status !== "archived").length;

  if (effectiveLimit !== undefined && activeTableCount >= effectiveLimit) {
    throw new Error("Table limit reached for this subscription.");
  }
}

async function generateUniqueTableToken(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = crypto.randomUUID().replaceAll("-", "");
    const existingTable = await ctx.db
      .query("tables")
      .withIndex("by_token", (q) => q.eq("token", token))
      .first();

    if (!existingTable) {
      return token;
    }
  }

  throw new Error("Unable to generate a unique table token.");
}

function buildQrUrl(storeSlug: string, token: string) {
  const params = new URLSearchParams({
    storeSlug: normalizeSlug(storeSlug),
    tableToken: token,
  });

  return `${customerBaseUrl}/order?${params.toString()}`;
}
