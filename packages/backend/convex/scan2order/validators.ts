import { v } from "convex/values";

export const staffRole = v.union(
  v.literal("owner"),
  v.literal("manager"),
  v.literal("cashier"),
  v.literal("kitchen"),
  v.literal("platform_admin"),
);

export const staffStatus = v.union(
  v.literal("invited"),
  v.literal("active"),
  v.literal("disabled"),
);

export const storeStatus = v.union(v.literal("active"), v.literal("archived"));

export const tableStatus = v.union(
  v.literal("available"),
  v.literal("occupied"),
  v.literal("pending_payment"),
  v.literal("disabled"),
  v.literal("archived"),
);

export const tableSessionStatus = v.union(
  v.literal("active"),
  v.literal("pending_payment"),
  v.literal("closed"),
  v.literal("expired"),
);

export const menuAvailability = v.union(
  v.literal("available"),
  v.literal("sold_out"),
  v.literal("hidden"),
);

export const orderStatus = v.union(
  v.literal("draft"),
  v.literal("submitted"),
  v.literal("accepted"),
  v.literal("preparing"),
  v.literal("ready"),
  v.literal("served"),
  v.literal("paid"),
  v.literal("closed"),
  v.literal("cancelled"),
);

export const paymentStatus = v.union(
  v.literal("unpaid"),
  v.literal("pending"),
  v.literal("paid"),
  v.literal("refunded"),
);

export const paymentMethod = v.union(
  v.literal("cash"),
  v.literal("gcash"),
  v.literal("maya"),
  v.literal("card"),
  v.literal("pay_at_cashier"),
);

export const subscriptionPlan = v.union(
  v.literal("free_trial"),
  v.literal("starter"),
  v.literal("growth"),
  v.literal("enterprise"),
);

export const subscriptionStatus = v.union(
  v.literal("trialing"),
  v.literal("active"),
  v.literal("past_due"),
  v.literal("cancelled"),
  v.literal("expired"),
);

export const discountType = v.union(v.literal("fixed"), v.literal("percentage"));

export const auditAction = v.union(
  v.literal("create"),
  v.literal("update"),
  v.literal("delete"),
  v.literal("archive"),
  v.literal("status_change"),
  v.literal("permission_change"),
  v.literal("subscription_change"),
);

export const notificationType = v.union(
  v.literal("order_created"),
  v.literal("order_accepted"),
  v.literal("order_preparing"),
  v.literal("order_ready"),
  v.literal("payment_received"),
  v.literal("menu_updated"),
  v.literal("item_sold_out"),
  v.literal("table_cleared"),
);

export const money = v.object({
  amount: v.number(),
  currency: v.literal("PHP"),
});

export const imageRef = v.object({
  storageId: v.optional(v.id("_storage")),
  url: v.optional(v.string()),
  alt: v.optional(v.string()),
});

export const businessHoursDay = v.object({
  day: v.union(
    v.literal("monday"),
    v.literal("tuesday"),
    v.literal("wednesday"),
    v.literal("thursday"),
    v.literal("friday"),
    v.literal("saturday"),
    v.literal("sunday"),
  ),
  isOpen: v.boolean(),
  opensAt: v.optional(v.string()),
  closesAt: v.optional(v.string()),
});

export const modifierSelectionRule = v.object({
  required: v.boolean(),
  minSelections: v.number(),
  maxSelections: v.number(),
});

export const selectedModifier = v.object({
  modifierGroupId: v.id("modifierGroups"),
  modifierOptionId: v.id("modifierOptions"),
  name: v.string(),
  priceDelta: v.number(),
});

export const selectedVariant = v.object({
  variantId: v.id("variants"),
  name: v.string(),
  priceDelta: v.number(),
});

export const orderItemSnapshot = v.object({
  menuItemId: v.optional(v.id("menuItems")),
  name: v.string(),
  sku: v.optional(v.string()),
  basePrice: v.number(),
  quantity: v.number(),
  selectedVariant: v.optional(selectedVariant),
  selectedModifiers: v.array(selectedModifier),
  specialInstructions: v.optional(v.string()),
  lineTotal: v.number(),
});

export const receiptSettings = v.object({
  header: v.optional(v.string()),
  footer: v.optional(v.string()),
  showVat: v.boolean(),
  showServiceCharge: v.boolean(),
});

export const planLimits = v.object({
  stores: v.optional(v.number()),
  tables: v.optional(v.number()),
  staff: v.optional(v.number()),
});
