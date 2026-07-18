import { defineTable } from "convex/server";
import { v } from "convex/values";

import {
  auditAction,
  businessHoursDay,
  discountType,
  imageRef,
  menuAvailability,
  modifierSelectionRule,
  money,
  notificationType,
  orderItemSnapshot,
  orderStatus,
  paymentMethod,
  paymentStatus,
  planLimits,
  receiptSettings,
  staffRole,
  staffStatus,
  storeStatus,
  subscriptionPlan,
  subscriptionStatus,
  tableSessionStatus,
  tableStatus,
} from "./validators";

export const merchants = defineTable({
  name: v.string(),
  slug: v.string(),
  ownerUserId: v.id("users"),
  contactEmail: v.optional(v.string()),
  contactNumber: v.optional(v.string()),
  status: v.union(v.literal("active"), v.literal("suspended"), v.literal("archived")),
  timezone: v.string(),
  currency: v.literal("PHP"),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_slug", ["slug"])
  .index("by_owner", ["ownerUserId"])
  .index("by_status", ["status"]);

export const stores = defineTable({
  merchantId: v.id("merchants"),
  name: v.string(),
  slug: v.string(),
  logo: v.optional(imageRef),
  address: v.optional(v.string()),
  contactNumber: v.optional(v.string()),
  businessHours: v.array(businessHoursDay),
  status: storeStatus,
  createdAt: v.number(),
  updatedAt: v.number(),
  archivedAt: v.optional(v.number()),
})
  .index("by_merchant", ["merchantId"])
  .index("by_slug", ["slug"])
  .index("by_merchant_status", ["merchantId", "status"]);

export const staff = defineTable({
  merchantId: v.id("merchants"),
  userId: v.optional(v.id("users")),
  email: v.string(),
  name: v.optional(v.string()),
  role: staffRole,
  storeIds: v.array(v.id("stores")),
  status: staffStatus,
  invitedByUserId: v.optional(v.id("users")),
  invitedAt: v.optional(v.number()),
  inviteTokenHash: v.optional(v.string()),
  inviteExpiresAt: v.optional(v.number()),
  acceptedAt: v.optional(v.number()),
  disabledAt: v.optional(v.number()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_user", ["userId"])
  .index("by_email", ["email"])
  .index("by_merchant_role", ["merchantId", "role"])
  .index("by_merchant_status", ["merchantId", "status"]);

export const roles = defineTable({
  merchantId: v.optional(v.id("merchants")),
  key: staffRole,
  name: v.string(),
  description: v.optional(v.string()),
  isSystem: v.boolean(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_key", ["key"]);

export const permissions = defineTable({
  roleId: v.id("roles"),
  key: v.string(),
  allowed: v.boolean(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_role", ["roleId"])
  .index("by_role_key", ["roleId", "key"]);

export const tables = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  name: v.string(),
  token: v.string(),
  qrUrl: v.string(),
  status: tableStatus,
  sortOrder: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
  archivedAt: v.optional(v.number()),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_store_status", ["storeId", "status"])
  .index("by_token", ["token"]);

export const tableSessions = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  tableId: v.id("tables"),
  sessionTokenHash: v.string(),
  status: tableSessionStatus,
  startedAt: v.number(),
  lastActivityAt: v.number(),
  expiresAt: v.number(),
  closedAt: v.optional(v.number()),
  closedByUserId: v.optional(v.id("users")),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_store_closed_at", ["storeId", "closedAt"])
  .index("by_table_status", ["tableId", "status"])
  .index("by_session_token_hash", ["sessionTokenHash"])
  .index("by_expires_at", ["expiresAt"]);

export const categories = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  name: v.string(),
  description: v.optional(v.string()),
  sortOrder: v.number(),
  availability: menuAvailability,
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_store_availability", ["storeId", "availability"]);

export const menuItems = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  categoryId: v.id("categories"),
  name: v.string(),
  description: v.optional(v.string()),
  price: money,
  image: v.optional(imageRef),
  sku: v.optional(v.string()),
  preparationTimeMinutes: v.optional(v.number()),
  availability: menuAvailability,
  sortOrder: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_category", ["categoryId"])
  .index("by_store_availability", ["storeId", "availability"]);

export const modifierGroups = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  menuItemId: v.optional(v.id("menuItems")),
  name: v.string(),
  selectionRule: modifierSelectionRule,
  sortOrder: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_menu_item", ["menuItemId"]);

export const modifierOptions = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  modifierGroupId: v.id("modifierGroups"),
  name: v.string(),
  priceDelta: money,
  availability: menuAvailability,
  sortOrder: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_group", ["modifierGroupId"]);

export const variants = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  menuItemId: v.id("menuItems"),
  name: v.string(),
  priceDelta: money,
  availability: menuAvailability,
  sortOrder: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_menu_item", ["menuItemId"]);

export const orders = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  tableId: v.id("tables"),
  tableSessionId: v.id("tableSessions"),
  orderNumber: v.string(),
  status: orderStatus,
  subtotal: money,
  discount: v.optional(
    v.object({
      type: discountType,
      value: v.number(),
      amount: money,
      reason: v.optional(v.string()),
    }),
  ),
  total: money,
  paymentStatus,
  customerNotes: v.optional(v.string()),
  submittedAt: v.optional(v.number()),
  acceptedAt: v.optional(v.number()),
  preparingAt: v.optional(v.number()),
  readyAt: v.optional(v.number()),
  servedAt: v.optional(v.number()),
  paidAt: v.optional(v.number()),
  closedAt: v.optional(v.number()),
  cancelledAt: v.optional(v.number()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_store_created_at", ["storeId", "createdAt"])
  .index("by_store_status", ["storeId", "status"])
  .index("by_session", ["tableSessionId"])
  .index("by_order_number", ["orderNumber"])
  .index("by_created_at", ["createdAt"]);

export const orderItems = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  orderId: v.id("orders"),
  tableSessionId: v.id("tableSessions"),
  snapshot: orderItemSnapshot,
  status: orderStatus,
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_order", ["orderId"])
  .index("by_session", ["tableSessionId"]);

export const payments = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.id("stores"),
  orderId: v.optional(v.id("orders")),
  tableSessionId: v.id("tableSessions"),
  method: paymentMethod,
  status: paymentStatus,
  amount: money,
  referenceNumber: v.optional(v.string()),
  receivedByUserId: v.optional(v.id("users")),
  paidAt: v.optional(v.number()),
  refundedAt: v.optional(v.number()),
  notes: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_order", ["orderId"])
  .index("by_session", ["tableSessionId"])
  .index("by_status", ["status"])
  .index("by_created_at", ["createdAt"]);

export const reportJobs = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  requestedByUserId: v.id("users"),
  status: v.union(
    v.literal("queued"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
  ),
  startAt: v.number(),
  endAt: v.number(),
  phase: v.union(v.literal("orders"), v.literal("sessions"), v.literal("completed")),
  storeIds: v.array(v.id("stores")),
  storeIndex: v.number(),
  cursor: v.optional(v.string()),
  processedOrders: v.number(),
  processedSessions: v.number(),
  aggregates: v.any(),
  error: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
  completedAt: v.optional(v.number()),
})
  .index("by_merchant", ["merchantId"])
  .index("by_merchant_status", ["merchantId", "status"])
  .index("by_requested_by", ["requestedByUserId"]);

export const reportResults = defineTable({
  reportJobId: v.id("reportJobs"),
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  startAt: v.number(),
  endAt: v.number(),
  generatedAt: v.number(),
  result: v.any(),
})
  .index("by_job", ["reportJobId"])
  .index("by_merchant_generated_at", ["merchantId", "generatedAt"]);

export const subscriptions = defineTable({
  merchantId: v.id("merchants"),
  plan: subscriptionPlan,
  status: subscriptionStatus,
  limits: planLimits,
  addOns: v.object({
    additionalTables: v.number(),
    additionalBranches: v.number(),
    additionalStaff: v.number(),
    whiteLabel: v.boolean(),
  }),
  trialStartedAt: v.optional(v.number()),
  trialEndsAt: v.optional(v.number()),
  currentPeriodStartedAt: v.optional(v.number()),
  currentPeriodEndsAt: v.optional(v.number()),
  manuallyManaged: v.boolean(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_status", ["status"])
  .index("by_plan", ["plan"]);

export const auditLogs = defineTable({
  merchantId: v.optional(v.id("merchants")),
  storeId: v.optional(v.id("stores")),
  actorUserId: v.optional(v.id("users")),
  action: auditAction,
  resourceType: v.string(),
  resourceId: v.optional(v.string()),
  summary: v.string(),
  metadata: v.optional(v.any()),
  createdAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_actor", ["actorUserId"])
  .index("by_created_at", ["createdAt"]);

export const activityLogs = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  actorUserId: v.optional(v.id("users")),
  activityType: v.string(),
  summary: v.string(),
  metadata: v.optional(v.any()),
  createdAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_actor", ["actorUserId"])
  .index("by_created_at", ["createdAt"]);

export const settings = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  timezone: v.string(),
  currency: v.literal("PHP"),
  orderNumberPrefix: v.string(),
  receipt: receiptSettings,
  sessionTimeoutMinutes: v.number(),
  serviceChargePercent: v.optional(v.number()),
  vatPercent: v.optional(v.number()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"]);

export const notifications = defineTable({
  merchantId: v.id("merchants"),
  storeId: v.optional(v.id("stores")),
  recipientUserId: v.optional(v.id("users")),
  type: notificationType,
  title: v.string(),
  body: v.optional(v.string()),
  readAt: v.optional(v.number()),
  metadata: v.optional(v.any()),
  createdAt: v.number(),
})
  .index("by_merchant", ["merchantId"])
  .index("by_store", ["storeId"])
  .index("by_recipient", ["recipientUserId"])
  .index("by_type", ["type"])
  .index("by_created_at", ["createdAt"]);

export const scan2orderTables = {
  merchants,
  stores,
  staff,
  roles,
  permissions,
  tables,
  tableSessions,
  categories,
  menuItems,
  modifierGroups,
  modifierOptions,
  variants,
  orders,
  orderItems,
  payments,
  reportJobs,
  reportResults,
  subscriptions,
  auditLogs,
  activityLogs,
  settings,
  notifications,
};
