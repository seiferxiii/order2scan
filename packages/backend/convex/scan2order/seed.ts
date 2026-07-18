import { v } from "convex/values";

import { mutation } from "../_generated/server";
import { permissions, requireUserId, rolePermissions } from "./access";
import { hashSessionToken } from "./sessions";
import { defaultBusinessHours, toTitleCase } from "./utils";

import type { Id, TableNames } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const demoMerchantSlug = "demo-merchant";
const demoStoreSlug = "demo-manila-cafe";
const customerBaseUrl = "https://scan2order.net";
const merchantRoles = ["owner", "manager", "cashier", "kitchen"] as const;

const php = (amount: number) => ({ amount, currency: "PHP" as const });

export const resetDemoData = mutation({
  args: {
    confirm: v.literal("RESET_SCAN2ORDER_DEMO"),
  },
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const now = Date.now();

    const existingMerchant = await ctx.db
      .query("merchants")
      .withIndex("by_slug", (q) => q.eq("slug", demoMerchantSlug))
      .first();

    if (existingMerchant) {
      if (existingMerchant.ownerUserId !== userId) {
        throw new Error("Demo merchant belongs to another account.");
      }

      await deleteMerchantData(ctx, existingMerchant._id);
    }

    const merchantId = await ctx.db.insert("merchants", {
      name: "Scan2Order Demo Merchant",
      slug: demoMerchantSlug,
      ownerUserId: userId,
      contactEmail: "owner@scan2order.test",
      contactNumber: "+63 917 000 0000",
      status: "active",
      timezone: "Asia/Manila",
      currency: "PHP",
      createdAt: now,
      updatedAt: now,
    });

    const storeId = await ctx.db.insert("stores", {
      merchantId,
      name: "Demo Manila Cafe",
      slug: demoStoreSlug,
      address: "123 Demo Street, Makati City",
      contactNumber: "+63 2 8123 4567",
      businessHours: [...defaultBusinessHours],
      status: "active",
      createdAt: now,
      updatedAt: now,
    });

    await createDefaultRolesAndPermissions(ctx, merchantId, now);
    await createDemoStaff(ctx, merchantId, storeId, userId, now);
    await createDemoSettingsAndSubscription(ctx, merchantId, storeId, now);

    const tables = await createDemoTables(ctx, merchantId, storeId, now);
    const menu = await createDemoMenu(ctx, merchantId, storeId, now);
    await createDemoOrders(ctx, merchantId, storeId, tables, menu, now);

    await ctx.db.insert("activityLogs", {
      merchantId,
      storeId,
      actorUserId: userId,
      activityType: "demo_seed_reset",
      summary: "Demo merchant data reset.",
      createdAt: now,
    });

    return {
      merchantId,
      storeId,
      storeSlug: demoStoreSlug,
      qrUrls: tables.map((table) => table.qrUrl),
    };
  },
});

async function deleteMerchantData(ctx: MutationCtx, merchantId: Id<"merchants">) {
  await deleteAll(
    await ctx.db
      .query("notifications")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("activityLogs")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("auditLogs")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("payments")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("orderItems")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("orders")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("tableSessions")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("modifierOptions")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("modifierGroups")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("variants")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("menuItems")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("categories")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("tables")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("settings")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("subscriptions")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(await ctx.db.query("permissions").collect(), ctx, async (permission) => {
    const role = await ctx.db.get(permission.roleId);
    return role?.merchantId === merchantId;
  });
  await deleteAll(
    await ctx.db
      .query("roles")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("staff")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await deleteAll(
    await ctx.db
      .query("stores")
      .withIndex("by_merchant", (q) => q.eq("merchantId", merchantId))
      .collect(),
    ctx,
  );
  await ctx.db.delete(merchantId);
}

async function deleteAll<T extends { _id: Id<TableNames> }>(
  docs: T[],
  ctx: MutationCtx,
  shouldDelete?: (doc: T) => Promise<boolean>,
) {
  for (const doc of docs) {
    if (!shouldDelete || (await shouldDelete(doc))) {
      await ctx.db.delete(doc._id);
    }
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
    summary: "Demo roles and permissions created.",
    metadata: { permissions: Object.values(permissions) },
    createdAt: now,
  });
}

async function createDemoStaff(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  userId: Id<"users">,
  now: number,
) {
  await ctx.db.insert("staff", {
    merchantId,
    userId,
    email: "owner@scan2order.test",
    name: "Demo Owner",
    role: "owner",
    storeIds: [storeId],
    status: "active",
    acceptedAt: now,
    createdAt: now,
    updatedAt: now,
  });

  const staff = [
    { email: "manager@scan2order.test", name: "Demo Manager", role: "manager" as const },
    { email: "cashier@scan2order.test", name: "Demo Cashier", role: "cashier" as const },
    { email: "kitchen@scan2order.test", name: "Demo Kitchen", role: "kitchen" as const },
  ];

  for (const member of staff) {
    await ctx.db.insert("staff", {
      merchantId,
      email: member.email,
      name: member.name,
      role: member.role,
      storeIds: [storeId],
      status: "invited",
      invitedByUserId: userId,
      invitedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }
}

async function createDemoSettingsAndSubscription(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  now: number,
) {
  await ctx.db.insert("subscriptions", {
    merchantId,
    plan: "growth",
    status: "active",
    limits: {
      stores: 3,
      tables: 50,
      staff: 10,
    },
    addOns: {
      additionalTables: 0,
      additionalBranches: 0,
      additionalStaff: 0,
      whiteLabel: false,
    },
    currentPeriodStartedAt: now,
    currentPeriodEndsAt: now + 30 * 24 * 60 * 60 * 1000,
    manuallyManaged: true,
    createdAt: now,
    updatedAt: now,
  });

  const receipt = {
    header: "Demo Manila Cafe",
    footer: "Salamat po!",
    showVat: true,
    showServiceCharge: false,
  };

  for (const settingsStoreId of [undefined, storeId]) {
    await ctx.db.insert("settings", {
      merchantId,
      storeId: settingsStoreId,
      timezone: "Asia/Manila",
      currency: "PHP",
      orderNumberPrefix: "S2O",
      receipt,
      sessionTimeoutMinutes: 180,
      vatPercent: 12,
      createdAt: now,
      updatedAt: now,
    });
  }
}

async function createDemoTables(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  now: number,
) {
  const tableNames = ["Table 1", "Table 2", "Table 3", "Patio 1", "Counter 1"] as const;
  const tables = [];

  for (const [index, tableName] of tableNames.entries()) {
    const token = `demo-${crypto.randomUUID().replaceAll("-", "")}`;
    const qrUrl = `${customerBaseUrl}/order?storeSlug=${demoStoreSlug}&tableToken=${token}`;
    const tableId = await ctx.db.insert("tables", {
      merchantId,
      storeId,
      name: tableName,
      token,
      qrUrl,
      status: index === 0 ? "occupied" : "available",
      sortOrder: index + 1,
      createdAt: now,
      updatedAt: now,
    });

    tables.push({ tableId, qrUrl });
  }

  return tables;
}

async function createDemoMenu(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  now: number,
) {
  const riceMealsId = await ctx.db.insert("categories", {
    merchantId,
    storeId,
    name: "Rice Meals",
    description: "Comfort plates for dine-in QR orders.",
    sortOrder: 1,
    availability: "available",
    createdAt: now,
    updatedAt: now,
  });
  const drinksId = await ctx.db.insert("categories", {
    merchantId,
    storeId,
    name: "Drinks",
    sortOrder: 2,
    availability: "available",
    createdAt: now,
    updatedAt: now,
  });

  const chickenAdoboId = await ctx.db.insert("menuItems", {
    merchantId,
    storeId,
    categoryId: riceMealsId,
    name: "Chicken Adobo Rice Bowl",
    description: "Soy-vinegar braised chicken with garlic rice.",
    price: php(189),
    sku: "RICE-ADOBO",
    preparationTimeMinutes: 12,
    availability: "available",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });
  const sisigId = await ctx.db.insert("menuItems", {
    merchantId,
    storeId,
    categoryId: riceMealsId,
    name: "Sizzling Sisig Plate",
    description: "Crispy pork sisig with calamansi and egg.",
    price: php(229),
    sku: "RICE-SISIG",
    preparationTimeMinutes: 15,
    availability: "available",
    sortOrder: 2,
    createdAt: now,
    updatedAt: now,
  });
  const calamansiId = await ctx.db.insert("menuItems", {
    merchantId,
    storeId,
    categoryId: drinksId,
    name: "Iced Calamansi Tea",
    price: php(89),
    sku: "DRINK-CAL",
    preparationTimeMinutes: 4,
    availability: "available",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });

  await ctx.db.insert("variants", {
    merchantId,
    storeId,
    menuItemId: chickenAdoboId,
    name: "Regular",
    priceDelta: php(0),
    availability: "available",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });
  const largeSisigId = await ctx.db.insert("variants", {
    merchantId,
    storeId,
    menuItemId: sisigId,
    name: "Large",
    priceDelta: php(60),
    availability: "available",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });

  const addOnsId = await ctx.db.insert("modifierGroups", {
    merchantId,
    storeId,
    name: "Add-ons",
    selectionRule: {
      required: false,
      minSelections: 0,
      maxSelections: 3,
    },
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });

  const eggId = await ctx.db.insert("modifierOptions", {
    merchantId,
    storeId,
    modifierGroupId: addOnsId,
    name: "Extra Egg",
    priceDelta: php(25),
    availability: "available",
    sortOrder: 1,
    createdAt: now,
    updatedAt: now,
  });
  await ctx.db.insert("modifierOptions", {
    merchantId,
    storeId,
    modifierGroupId: addOnsId,
    name: "Extra Garlic Rice",
    priceDelta: php(35),
    availability: "available",
    sortOrder: 2,
    createdAt: now,
    updatedAt: now,
  });

  return {
    chickenAdoboId,
    sisigId,
    calamansiId,
    largeSisigId,
    eggId,
  };
}

async function createDemoOrders(
  ctx: MutationCtx,
  merchantId: Id<"merchants">,
  storeId: Id<"stores">,
  tables: Array<{ tableId: Id<"tables">; qrUrl: string }>,
  menu: {
    chickenAdoboId: Id<"menuItems">;
    sisigId: Id<"menuItems">;
    calamansiId: Id<"menuItems">;
    largeSisigId: Id<"variants">;
    eggId: Id<"modifierOptions">;
  },
  now: number,
) {
  const firstTable = tables[0];

  if (!firstTable) {
    throw new Error("Demo table was not created.");
  }

  const sessionToken = `demo-session-${crypto.randomUUID().replaceAll("-", "")}`;
  const tableSessionId = await ctx.db.insert("tableSessions", {
    merchantId,
    storeId,
    tableId: firstTable.tableId,
    sessionTokenHash: await hashSessionToken(sessionToken),
    status: "active",
    startedAt: now - 18 * 60 * 1000,
    lastActivityAt: now - 2 * 60 * 1000,
    expiresAt: now + 180 * 60 * 1000,
  });

  const submittedOrderId = await ctx.db.insert("orders", {
    merchantId,
    storeId,
    tableId: firstTable.tableId,
    tableSessionId,
    orderNumber: "S2O-0001",
    status: "preparing",
    subtotal: php(403),
    total: php(403),
    paymentStatus: "unpaid",
    customerNotes: "Less ice for the tea.",
    submittedAt: now - 16 * 60 * 1000,
    acceptedAt: now - 14 * 60 * 1000,
    preparingAt: now - 10 * 60 * 1000,
    createdAt: now - 16 * 60 * 1000,
    updatedAt: now - 10 * 60 * 1000,
  });

  await ctx.db.insert("orderItems", {
    merchantId,
    storeId,
    orderId: submittedOrderId,
    tableSessionId,
    snapshot: {
      menuItemId: menu.sisigId,
      name: "Sizzling Sisig Plate",
      sku: "RICE-SISIG",
      basePrice: 229,
      quantity: 1,
      selectedVariant: {
        variantId: menu.largeSisigId,
        name: "Large",
        priceDelta: 60,
      },
      selectedModifiers: [
        {
          modifierGroupId: await getModifierGroupForOption(ctx, menu.eggId),
          modifierOptionId: menu.eggId,
          name: "Extra Egg",
          priceDelta: 25,
        },
      ],
      lineTotal: 314,
    },
    status: "preparing",
    createdAt: now - 16 * 60 * 1000,
    updatedAt: now - 10 * 60 * 1000,
  });

  await ctx.db.insert("orderItems", {
    merchantId,
    storeId,
    orderId: submittedOrderId,
    tableSessionId,
    snapshot: {
      menuItemId: menu.calamansiId,
      name: "Iced Calamansi Tea",
      sku: "DRINK-CAL",
      basePrice: 89,
      quantity: 1,
      selectedModifiers: [],
      specialInstructions: "Less ice",
      lineTotal: 89,
    },
    status: "preparing",
    createdAt: now - 16 * 60 * 1000,
    updatedAt: now - 10 * 60 * 1000,
  });

  await ctx.db.insert("notifications", {
    merchantId,
    storeId,
    type: "order_created",
    title: "New order",
    body: "Order S2O-0001 was submitted.",
    metadata: { orderId: submittedOrderId, tableId: firstTable.tableId },
    createdAt: now - 16 * 60 * 1000,
  });
}

async function getModifierGroupForOption(ctx: MutationCtx, optionId: Id<"modifierOptions">) {
  const option = await ctx.db.get(optionId);

  if (!option) {
    throw new Error("Demo modifier option was not created.");
  }

  return option.modifierGroupId;
}
