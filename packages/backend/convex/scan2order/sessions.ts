import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { normalizeSlug } from "./utils";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const defaultSessionTimeoutMinutes = 180;

export const resolveQr = query({
  args: {
    storeSlug: v.string(),
    tableToken: v.string(),
  },
  handler: async (ctx, args) => {
    const resolved = await resolvePublicTable(ctx, args.storeSlug, args.tableToken);

    if (!resolved) {
      return null;
    }

    return {
      merchant: {
        name: resolved.merchant.name,
        slug: resolved.merchant.slug,
      },
      store: {
        name: resolved.store.name,
        slug: resolved.store.slug,
        logo: resolved.store.logo,
        address: resolved.store.address,
      },
      table: {
        name: resolved.table.name,
        status: resolved.table.status,
      },
    };
  },
});

export const startOrResume = mutation({
  args: {
    storeSlug: v.string(),
    tableToken: v.string(),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const resolved = await resolvePublicTable(ctx, args.storeSlug, args.tableToken);

    if (!resolved) {
      throw new Error("Invalid QR code.");
    }

    const now = Date.now();
    let table = resolved.table;

    if (table.status === "disabled" || table.status === "archived") {
      throw new Error("This table is not accepting orders.");
    }

    await expireInactiveTableSessions(ctx, table._id, now);
    table = (await ctx.db.get(table._id)) ?? table;

    if (table.status === "pending_payment") {
      throw new Error("This table is pending payment.");
    }

    const timeoutMinutes = await getSessionTimeoutMinutes(
      ctx,
      resolved.merchant._id,
      resolved.store._id,
    );

    if (args.sessionToken) {
      const existingSession = await findActiveSessionByToken(ctx, args.sessionToken, now);

      if (
        existingSession &&
        existingSession.merchantId === resolved.merchant._id &&
        existingSession.storeId === resolved.store._id &&
        existingSession.tableId === table._id
      ) {
        const expiresAt = now + timeoutMinutes * 60 * 1000;
        await ctx.db.patch(existingSession._id, {
          lastActivityAt: now,
          expiresAt,
        });

        return {
          sessionId: existingSession._id,
          sessionToken: args.sessionToken,
          expiresAt,
          status: existingSession.status,
        };
      }
    }

    const sessionToken =
      crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    const sessionTokenHash = await hashSessionToken(sessionToken);
    const expiresAt = now + timeoutMinutes * 60 * 1000;
    const sessionId = await ctx.db.insert("tableSessions", {
      merchantId: resolved.merchant._id,
      storeId: resolved.store._id,
      tableId: table._id,
      sessionTokenHash,
      status: "active",
      startedAt: now,
      lastActivityAt: now,
      expiresAt,
    });

    if (table.status === "available") {
      await ctx.db.patch(table._id, {
        status: "occupied",
        updatedAt: now,
      });
    }

    return {
      sessionId,
      sessionToken,
      expiresAt,
      status: "active",
    };
  },
});

export const getSession = query({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const session = await findActiveSessionByToken(ctx, args.sessionToken, now);

    if (!session) {
      return null;
    }

    const [merchant, store, table] = await Promise.all([
      ctx.db.get(session.merchantId),
      ctx.db.get(session.storeId),
      ctx.db.get(session.tableId),
    ]);

    if (!merchant || !store || !table) {
      return null;
    }

    return {
      session,
      merchant: {
        name: merchant.name,
        slug: merchant.slug,
      },
      store: {
        name: store.name,
        slug: store.slug,
      },
      table: {
        name: table.name,
        status: table.status,
      },
    };
  },
});

export const close = mutation({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args) => {
    const session = await findActiveSessionByToken(ctx, args.sessionToken, Date.now());

    if (!session) {
      throw new Error("Active session not found.");
    }

    await closeSession(ctx, session, "closed");
  },
});

async function resolvePublicTable(
  ctx: QueryCtx | MutationCtx,
  storeSlug: string,
  tableToken: string,
) {
  const store = await ctx.db
    .query("stores")
    .withIndex("by_slug", (q) => q.eq("slug", normalizeSlug(storeSlug)))
    .first();

  if (!store || store.status !== "active") {
    return null;
  }

  const table = await ctx.db
    .query("tables")
    .withIndex("by_token", (q) => q.eq("token", tableToken))
    .first();

  if (!table || table.storeId !== store._id || table.status === "archived") {
    return null;
  }

  const merchant = await ctx.db.get(store.merchantId);

  if (!merchant || merchant.status !== "active") {
    return null;
  }

  return { merchant, store, table };
}

async function getSessionTimeoutMinutes(
  ctx: QueryCtx | MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
) {
  const storeSettings = await ctx.db
    .query("settings")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .first();

  if (storeSettings) {
    return storeSettings.sessionTimeoutMinutes;
  }

  const merchantSettings = await ctx.db
    .query("settings")
    .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
    .first();

  return merchantSettings?.sessionTimeoutMinutes ?? defaultSessionTimeoutMinutes;
}

export async function findActiveSessionByToken(
  ctx: QueryCtx | MutationCtx,
  sessionToken: string,
  now: number,
) {
  const sessionTokenHash = await hashSessionToken(sessionToken);
  const session = await ctx.db
    .query("tableSessions")
    .withIndex("by_session_token_hash", (q) => q.eq("sessionTokenHash", sessionTokenHash))
    .first();

  if (!session || session.status !== "active" || session.expiresAt <= now) {
    return null;
  }

  return session;
}

async function closeSession(
  ctx: MutationCtx,
  session: Doc<"tableSessions">,
  status: "closed" | "expired",
) {
  const now = Date.now();
  await ctx.db.patch(session._id, {
    status,
    closedAt: now,
    lastActivityAt: now,
  });

  const activeSession = await ctx.db
    .query("tableSessions")
    .withIndex("by_table_status", (q) => q.eq("tableId", session.tableId).eq("status", "active"))
    .first();

  if (!activeSession) {
    await ctx.db.patch(session.tableId, {
      status: status === "expired" ? "available" : "pending_payment",
      updatedAt: now,
    });
  }
}

async function expireInactiveTableSessions(ctx: MutationCtx, tableId: Id<"tables">, now: number) {
  const activeSessions = await ctx.db
    .query("tableSessions")
    .withIndex("by_table_status", (q) => q.eq("tableId", tableId).eq("status", "active"))
    .collect();

  const expiredSessions = activeSessions.filter((session) => session.expiresAt <= now);

  if (expiredSessions.length === 0) {
    return;
  }

  for (const session of expiredSessions) {
    await ctx.db.patch(session._id, {
      status: "expired",
      closedAt: now,
      lastActivityAt: now,
    });
  }

  const hasOpenActiveSession = activeSessions.some((session) => session.expiresAt > now);
  const table = await ctx.db.get(tableId);

  if (!hasOpenActiveSession && table?.status === "occupied") {
    await ctx.db.patch(tableId, {
      status: "available",
      updatedAt: now,
    });
  }
}

export async function hashSessionToken(sessionToken: string) {
  const bytes = new TextEncoder().encode(sessionToken);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
