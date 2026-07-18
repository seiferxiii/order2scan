import { v } from "convex/values";

import { mutation, query } from "../_generated/server";
import { permissions, requireMerchantStaff } from "./access";
import { imageRef, menuAvailability, modifierSelectionRule } from "./validators";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

const phpMoney = v.object({
  amount: v.number(),
  currency: v.literal("PHP"),
});

const cartItemInput = v.object({
  menuItemId: v.id("menuItems"),
  quantity: v.number(),
  variantId: v.optional(v.id("variants")),
  modifierOptionIds: v.array(v.id("modifierOptions")),
  specialInstructions: v.optional(v.string()),
});

export const listForManagement = query({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.menuManage,
      storeId: store._id,
    });

    return await readStoreMenu(ctx, store._id, false);
  },
});

export const generateImageUploadUrl = mutation({
  args: {
    storeId: v.id("stores"),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.menuManage,
      storeId: store._id,
    });

    return await ctx.storage.generateUploadUrl();
  },
});

export const publicMenu = query({
  args: {
    storeSlug: v.string(),
  },
  handler: async (ctx, args) => {
    const store = await ctx.db
      .query("stores")
      .withIndex("by_slug", (q) => q.eq("slug", args.storeSlug.trim().toLowerCase()))
      .first();

    if (!store || store.status !== "active") {
      return null;
    }

    return await readStoreMenu(ctx, store._id, true);
  },
});

export const createCategory = mutation({
  args: {
    storeId: v.id("stores"),
    name: v.string(),
    description: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
    availability: v.optional(menuAvailability),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.menuManage,
      storeId: store._id,
    });
    const now = Date.now();
    const categoryId = await ctx.db.insert("categories", {
      merchantId: store.merchantId,
      storeId: store._id,
      name: args.name.trim(),
      description: trimOptional(args.description),
      sortOrder: args.sortOrder ?? now,
      availability: args.availability ?? "available",
      createdAt: now,
      updatedAt: now,
    });

    await logMenuActivity(ctx, {
      merchantId: store.merchantId,
      storeId: store._id,
      actorUserId: staffMember.userId,
      summary: `Category "${args.name.trim()}" created.`,
      resourceId: categoryId,
    });

    return categoryId;
  },
});

export const updateCategory = mutation({
  args: {
    categoryId: v.id("categories"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    sortOrder: v.optional(v.number()),
    availability: v.optional(menuAvailability),
  },
  handler: async (ctx, args) => {
    const category = await requireCategory(ctx, args.categoryId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: category.merchantId,
      permission: permissions.menuManage,
      storeId: category.storeId,
    });

    await ctx.db.patch(category._id, {
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.description !== undefined ? { description: trimOptional(args.description) } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      ...(args.availability !== undefined ? { availability: args.availability } : {}),
      updatedAt: Date.now(),
    });

    await logMenuActivity(ctx, {
      merchantId: category.merchantId,
      storeId: category.storeId,
      actorUserId: staffMember.userId,
      summary: `Category "${args.name?.trim() ?? category.name}" updated.`,
      resourceId: category._id,
    });
  },
});

export const createMenuItem = mutation({
  args: {
    categoryId: v.id("categories"),
    name: v.string(),
    description: v.optional(v.string()),
    price: phpMoney,
    image: v.optional(imageRef),
    sku: v.optional(v.string()),
    preparationTimeMinutes: v.optional(v.number()),
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const category = await requireCategory(ctx, args.categoryId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: category.merchantId,
      permission: permissions.menuManage,
      storeId: category.storeId,
    });
    validatePrice(args.price.amount);

    const now = Date.now();
    const itemId = await ctx.db.insert("menuItems", {
      merchantId: category.merchantId,
      storeId: category.storeId,
      categoryId: category._id,
      name: args.name.trim(),
      description: trimOptional(args.description),
      price: args.price,
      image: args.image,
      sku: trimOptional(args.sku),
      preparationTimeMinutes: args.preparationTimeMinutes,
      availability: args.availability ?? "available",
      sortOrder: args.sortOrder ?? now,
      createdAt: now,
      updatedAt: now,
    });

    await logMenuActivity(ctx, {
      merchantId: category.merchantId,
      storeId: category.storeId,
      actorUserId: staffMember.userId,
      summary: `Menu item "${args.name.trim()}" created.`,
      resourceId: itemId,
    });

    return itemId;
  },
});

export const updateMenuItem = mutation({
  args: {
    menuItemId: v.id("menuItems"),
    categoryId: v.optional(v.id("categories")),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    price: v.optional(phpMoney),
    image: v.optional(imageRef),
    sku: v.optional(v.string()),
    preparationTimeMinutes: v.optional(v.number()),
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await requireMenuItem(ctx, args.menuItemId);
    const staffMember = await requireMerchantStaff(ctx, {
      merchantId: item.merchantId,
      permission: permissions.menuManage,
      storeId: item.storeId,
    });

    if (args.price) {
      validatePrice(args.price.amount);
    }

    if (args.categoryId) {
      const category = await requireCategory(ctx, args.categoryId);
      if (category.storeId !== item.storeId) {
        throw new Error("Menu item category must belong to the same store.");
      }
    }

    await ctx.db.patch(item._id, {
      ...(args.categoryId !== undefined ? { categoryId: args.categoryId } : {}),
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.description !== undefined ? { description: trimOptional(args.description) } : {}),
      ...(args.price !== undefined ? { price: args.price } : {}),
      ...(args.image !== undefined ? { image: args.image } : {}),
      ...(args.sku !== undefined ? { sku: trimOptional(args.sku) } : {}),
      ...(args.preparationTimeMinutes !== undefined
        ? { preparationTimeMinutes: args.preparationTimeMinutes }
        : {}),
      ...(args.availability !== undefined ? { availability: args.availability } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      updatedAt: Date.now(),
    });

    await logMenuActivity(ctx, {
      merchantId: item.merchantId,
      storeId: item.storeId,
      actorUserId: staffMember.userId,
      summary: `Menu item "${args.name?.trim() ?? item.name}" updated.`,
      resourceId: item._id,
    });

    if (args.availability === "sold_out") {
      await ctx.db.insert("notifications", {
        merchantId: item.merchantId,
        storeId: item.storeId,
        type: "item_sold_out",
        title: "Item sold out",
        body: `${args.name?.trim() ?? item.name} was marked sold out.`,
        metadata: { menuItemId: item._id },
        createdAt: Date.now(),
      });
    }
  },
});

export const createVariant = mutation({
  args: {
    menuItemId: v.id("menuItems"),
    name: v.string(),
    priceDelta: phpMoney,
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await requireMenuItem(ctx, args.menuItemId);
    await requireMerchantStaff(ctx, {
      merchantId: item.merchantId,
      permission: permissions.menuManage,
      storeId: item.storeId,
    });
    validatePrice(args.priceDelta.amount);

    const now = Date.now();
    return await ctx.db.insert("variants", {
      merchantId: item.merchantId,
      storeId: item.storeId,
      menuItemId: item._id,
      name: args.name.trim(),
      priceDelta: args.priceDelta,
      availability: args.availability ?? "available",
      sortOrder: args.sortOrder ?? now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateVariant = mutation({
  args: {
    variantId: v.id("variants"),
    name: v.optional(v.string()),
    priceDelta: v.optional(phpMoney),
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const variant = await requireVariant(ctx, args.variantId);
    await requireMerchantStaff(ctx, {
      merchantId: variant.merchantId,
      permission: permissions.menuManage,
      storeId: variant.storeId,
    });

    if (args.priceDelta) {
      validatePrice(args.priceDelta.amount);
    }

    await ctx.db.patch(variant._id, {
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.priceDelta !== undefined ? { priceDelta: args.priceDelta } : {}),
      ...(args.availability !== undefined ? { availability: args.availability } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const createModifierGroup = mutation({
  args: {
    storeId: v.id("stores"),
    menuItemId: v.optional(v.id("menuItems")),
    name: v.string(),
    selectionRule: modifierSelectionRule,
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    await requireMerchantStaff(ctx, {
      merchantId: store.merchantId,
      permission: permissions.menuManage,
      storeId: store._id,
    });

    if (args.menuItemId) {
      const item = await requireMenuItem(ctx, args.menuItemId);
      if (item.storeId !== store._id) {
        throw new Error("Modifier group item must belong to the same store.");
      }
    }

    validateSelectionRule(args.selectionRule);
    const now = Date.now();
    return await ctx.db.insert("modifierGroups", {
      merchantId: store.merchantId,
      storeId: store._id,
      menuItemId: args.menuItemId,
      name: args.name.trim(),
      selectionRule: args.selectionRule,
      sortOrder: args.sortOrder ?? now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateModifierGroup = mutation({
  args: {
    modifierGroupId: v.id("modifierGroups"),
    menuItemId: v.optional(v.id("menuItems")),
    name: v.optional(v.string()),
    selectionRule: v.optional(modifierSelectionRule),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const group = await requireModifierGroup(ctx, args.modifierGroupId);
    await requireMerchantStaff(ctx, {
      merchantId: group.merchantId,
      permission: permissions.menuManage,
      storeId: group.storeId,
    });

    if (args.menuItemId) {
      const item = await requireMenuItem(ctx, args.menuItemId);
      if (item.storeId !== group.storeId) {
        throw new Error("Modifier group item must belong to the same store.");
      }
    }

    if (args.selectionRule) {
      validateSelectionRule(args.selectionRule);
    }

    await ctx.db.patch(group._id, {
      ...(args.menuItemId !== undefined ? { menuItemId: args.menuItemId } : {}),
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.selectionRule !== undefined ? { selectionRule: args.selectionRule } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const createModifierOption = mutation({
  args: {
    modifierGroupId: v.id("modifierGroups"),
    name: v.string(),
    priceDelta: phpMoney,
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const group = await requireModifierGroup(ctx, args.modifierGroupId);
    await requireMerchantStaff(ctx, {
      merchantId: group.merchantId,
      permission: permissions.menuManage,
      storeId: group.storeId,
    });
    validatePrice(args.priceDelta.amount);

    const now = Date.now();
    return await ctx.db.insert("modifierOptions", {
      merchantId: group.merchantId,
      storeId: group.storeId,
      modifierGroupId: group._id,
      name: args.name.trim(),
      priceDelta: args.priceDelta,
      availability: args.availability ?? "available",
      sortOrder: args.sortOrder ?? now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateModifierOption = mutation({
  args: {
    modifierOptionId: v.id("modifierOptions"),
    name: v.optional(v.string()),
    priceDelta: v.optional(phpMoney),
    availability: v.optional(menuAvailability),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const option = await requireModifierOption(ctx, args.modifierOptionId);
    await requireMerchantStaff(ctx, {
      merchantId: option.merchantId,
      permission: permissions.menuManage,
      storeId: option.storeId,
    });

    if (args.priceDelta) {
      validatePrice(args.priceDelta.amount);
    }

    await ctx.db.patch(option._id, {
      ...(args.name !== undefined ? { name: args.name.trim() } : {}),
      ...(args.priceDelta !== undefined ? { priceDelta: args.priceDelta } : {}),
      ...(args.availability !== undefined ? { availability: args.availability } : {}),
      ...(args.sortOrder !== undefined ? { sortOrder: args.sortOrder } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const validateCart = query({
  args: {
    storeId: v.id("stores"),
    items: v.array(cartItemInput),
  },
  handler: async (ctx, args) => {
    const store = await requireActiveStore(ctx, args.storeId);
    return await buildOrderItemSnapshots(ctx, store._id, args.items);
  },
});

export async function buildOrderItemSnapshots(
  ctx: QueryCtx | MutationCtx,
  storeId: Id<"stores">,
  items: Array<{
    menuItemId: Id<"menuItems">;
    quantity: number;
    variantId?: Id<"variants">;
    modifierOptionIds: Id<"modifierOptions">[];
    specialInstructions?: string;
  }>,
) {
  const snapshots = [];
  let subtotal = 0;

  for (const itemInput of items) {
    if (!Number.isInteger(itemInput.quantity) || itemInput.quantity < 1) {
      throw new Error("Item quantity must be at least 1.");
    }

    const item = await ctx.db.get(itemInput.menuItemId);
    if (!item || item.storeId !== storeId || item.availability !== "available") {
      throw new Error("Menu item is not available.");
    }

    let variantSnapshot;
    let unitPrice = item.price.amount;

    if (itemInput.variantId) {
      const variant = await ctx.db.get(itemInput.variantId);
      if (
        !variant ||
        variant.menuItemId !== item._id ||
        variant.storeId !== storeId ||
        variant.availability !== "available"
      ) {
        throw new Error("Selected variant is not available.");
      }

      unitPrice += variant.priceDelta.amount;
      variantSnapshot = {
        variantId: variant._id,
        name: variant.name,
        priceDelta: variant.priceDelta.amount,
      };
    }

    const selectedModifiers = [];
    const optionsByGroup = new Map<Id<"modifierGroups">, Doc<"modifierOptions">[]>();

    for (const optionId of itemInput.modifierOptionIds) {
      const option = await ctx.db.get(optionId);
      if (!option || option.storeId !== storeId || option.availability !== "available") {
        throw new Error("Selected modifier option is not available.");
      }

      const group = await ctx.db.get(option.modifierGroupId);
      if (
        !group ||
        group.storeId !== storeId ||
        (group.menuItemId !== undefined && group.menuItemId !== item._id)
      ) {
        throw new Error("Selected modifier option does not apply to this item.");
      }

      const groupOptions = optionsByGroup.get(group._id) ?? [];
      groupOptions.push(option);
      optionsByGroup.set(group._id, groupOptions);
      unitPrice += option.priceDelta.amount;
      selectedModifiers.push({
        modifierGroupId: group._id,
        modifierOptionId: option._id,
        name: option.name,
        priceDelta: option.priceDelta.amount,
      });
    }

    await validateRequiredModifierGroups(ctx, storeId, item._id, optionsByGroup);

    const lineTotal = unitPrice * itemInput.quantity;
    subtotal += lineTotal;
    snapshots.push({
      menuItemId: item._id,
      name: item.name,
      sku: item.sku,
      basePrice: item.price.amount,
      quantity: itemInput.quantity,
      selectedVariant: variantSnapshot,
      selectedModifiers,
      specialInstructions: trimOptional(itemInput.specialInstructions),
      lineTotal,
    });
  }

  return {
    items: snapshots,
    subtotal: {
      amount: subtotal,
      currency: "PHP" as const,
    },
  };
}

async function readStoreMenu(ctx: QueryCtx, storeId: Id<"stores">, publicOnly: boolean) {
  const categories = await ctx.db
    .query("categories")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const items = await ctx.db
    .query("menuItems")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const variants = await ctx.db
    .query("variants")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const modifierGroups = await ctx.db
    .query("modifierGroups")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const modifierOptions = await ctx.db
    .query("modifierOptions")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();

  const visibleCategories = publicOnly
    ? categories.filter((category) => category.availability === "available")
    : categories;
  const visibleItems = publicOnly
    ? items.filter((item) => item.availability === "available")
    : items;
  const visibleVariants = publicOnly
    ? variants.filter((variant) => variant.availability === "available")
    : variants;
  const visibleOptions = publicOnly
    ? modifierOptions.filter((option) => option.availability === "available")
    : modifierOptions;

  const menu = await Promise.all(
    visibleCategories
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map(async (category) => ({
        ...category,
        items: await Promise.all(
          visibleItems
            .filter((item) => item.categoryId === category._id)
            .sort((left, right) => left.sortOrder - right.sortOrder)
            .map(async (item) => ({
              ...item,
              image: await resolveImage(ctx, item.image),
              variants: visibleVariants
                .filter((variant) => variant.menuItemId === item._id)
                .sort((left, right) => left.sortOrder - right.sortOrder),
              modifierGroups: modifierGroups
                .filter((group) => group.menuItemId === undefined || group.menuItemId === item._id)
                .sort((left, right) => left.sortOrder - right.sortOrder)
                .map((group) => ({
                  ...group,
                  options: visibleOptions
                    .filter((option) => option.modifierGroupId === group._id)
                    .sort((left, right) => left.sortOrder - right.sortOrder),
                })),
            })),
        ),
      })),
  );

  return menu;
}

async function resolveImage(ctx: QueryCtx, image: Doc<"menuItems">["image"]) {
  if (!image) {
    return undefined;
  }

  if (!image.storageId) {
    return image;
  }

  const url = await ctx.storage.getUrl(image.storageId);

  return {
    ...image,
    url: url ?? image.url,
  };
}

async function validateRequiredModifierGroups(
  ctx: QueryCtx | MutationCtx,
  storeId: Id<"stores">,
  menuItemId: Id<"menuItems">,
  optionsByGroup: Map<Id<"modifierGroups">, Doc<"modifierOptions">[]>,
) {
  const groups = await ctx.db
    .query("modifierGroups")
    .withIndex("by_store", (q) => q.eq("storeId", storeId))
    .collect();
  const applicableGroups = groups.filter(
    (group) => group.menuItemId === undefined || group.menuItemId === menuItemId,
  );

  for (const group of applicableGroups) {
    const selectedCount = optionsByGroup.get(group._id)?.length ?? 0;
    if (group.selectionRule.required && selectedCount < group.selectionRule.minSelections) {
      throw new Error(`Modifier group "${group.name}" requires more selections.`);
    }
    if (selectedCount > group.selectionRule.maxSelections) {
      throw new Error(`Modifier group "${group.name}" has too many selections.`);
    }
  }
}

async function requireActiveStore(ctx: QueryCtx | MutationCtx, storeId: Id<"stores">) {
  const store = await ctx.db.get(storeId);

  if (!store || store.status !== "active") {
    throw new Error("Active store not found.");
  }

  return store;
}

async function requireCategory(ctx: MutationCtx, categoryId: Id<"categories">) {
  const category = await ctx.db.get(categoryId);

  if (!category) {
    throw new Error("Category not found.");
  }

  return category;
}

async function requireMenuItem(ctx: MutationCtx | QueryCtx, menuItemId: Id<"menuItems">) {
  const item = await ctx.db.get(menuItemId);

  if (!item) {
    throw new Error("Menu item not found.");
  }

  return item;
}

async function requireVariant(ctx: MutationCtx, variantId: Id<"variants">) {
  const variant = await ctx.db.get(variantId);

  if (!variant) {
    throw new Error("Variant not found.");
  }

  return variant;
}

async function requireModifierGroup(ctx: MutationCtx, modifierGroupId: Id<"modifierGroups">) {
  const group = await ctx.db.get(modifierGroupId);

  if (!group) {
    throw new Error("Modifier group not found.");
  }

  return group;
}

async function requireModifierOption(ctx: MutationCtx, modifierOptionId: Id<"modifierOptions">) {
  const option = await ctx.db.get(modifierOptionId);

  if (!option) {
    throw new Error("Modifier option not found.");
  }

  return option;
}

async function logMenuActivity(
  ctx: MutationCtx,
  args: {
    merchantId: Id<"merchants">;
    storeId: Id<"stores">;
    actorUserId?: Id<"users">;
    summary: string;
    resourceId: string;
  },
) {
  await ctx.db.insert("activityLogs", {
    merchantId: args.merchantId,
    storeId: args.storeId,
    actorUserId: args.actorUserId,
    activityType: "menu_updated",
    summary: args.summary,
    metadata: { resourceId: args.resourceId },
    createdAt: Date.now(),
  });

  await ctx.db.insert("notifications", {
    merchantId: args.merchantId,
    storeId: args.storeId,
    type: "menu_updated",
    title: "Menu updated",
    body: args.summary,
    createdAt: Date.now(),
  });
}

function validatePrice(amount: number) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Price must be zero or greater.");
  }
}

function validateSelectionRule(rule: {
  required: boolean;
  minSelections: number;
  maxSelections: number;
}) {
  if (rule.minSelections < 0 || rule.maxSelections < 0) {
    throw new Error("Modifier selection counts cannot be negative.");
  }
  if (rule.minSelections > rule.maxSelections) {
    throw new Error("Minimum selections cannot exceed maximum selections.");
  }
  if (rule.required && rule.maxSelections < 1) {
    throw new Error("Required modifier groups must allow at least one selection.");
  }
}

function trimOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
