import { getAuthUserId } from "@convex-dev/auth/server";

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const permissions = {
  dashboardRead: "dashboard:read",
  storesManage: "stores:manage",
  staffManage: "staff:manage",
  tablesManage: "tables:manage",
  menuManage: "menu:manage",
  kitchenUse: "kitchen:use",
  cashierUse: "cashier:use",
  reportsRead: "reports:read",
  subscriptionsManage: "subscriptions:manage",
  platformAdmin: "platform:admin",
} as const;

export type Permission = (typeof permissions)[keyof typeof permissions];

export const rolePermissions = {
  owner: [
    permissions.dashboardRead,
    permissions.storesManage,
    permissions.staffManage,
    permissions.tablesManage,
    permissions.menuManage,
    permissions.kitchenUse,
    permissions.cashierUse,
    permissions.reportsRead,
    permissions.subscriptionsManage,
  ],
  manager: [
    permissions.dashboardRead,
    permissions.storesManage,
    permissions.staffManage,
    permissions.tablesManage,
    permissions.menuManage,
    permissions.kitchenUse,
    permissions.cashierUse,
    permissions.reportsRead,
  ],
  cashier: [permissions.dashboardRead, permissions.cashierUse],
  kitchen: [permissions.kitchenUse],
  platform_admin: [permissions.platformAdmin],
} as const satisfies Record<Doc<"staff">["role"], readonly Permission[]>;

export class AuthzError extends Error {
  constructor(
    message: string,
    public readonly code: "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND",
  ) {
    super(message);
    this.name = "AuthzError";
  }
}

type Ctx = QueryCtx | MutationCtx;

export async function requireUserId(ctx: Ctx) {
  const userId = await getAuthUserId(ctx);

  if (!userId) {
    throw new AuthzError("Authentication required.", "UNAUTHENTICATED");
  }

  return userId;
}

export function hasPermission(role: Doc<"staff">["role"], permission: Permission) {
  return (rolePermissions[role] as readonly Permission[]).includes(permission);
}

export async function requireMerchantStaff(
  ctx: Ctx,
  args: {
    merchantId: Id<"merchants">;
    permission?: Permission;
    storeId?: Id<"stores">;
  },
) {
  const userId = await requireUserId(ctx);
  const staffMember = await ctx.db
    .query("staff")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.eq(q.field("merchantId"), args.merchantId))
    .first();

  if (!staffMember || staffMember.status !== "active") {
    throw new AuthzError("Active staff access is required.", "FORBIDDEN");
  }

  if (args.permission && !hasPermission(staffMember.role, args.permission)) {
    throw new AuthzError("You do not have permission for this action.", "FORBIDDEN");
  }

  if (args.storeId && !canAccessStore(staffMember, args.storeId)) {
    throw new AuthzError("You do not have access to this store.", "FORBIDDEN");
  }

  return staffMember;
}

export async function requirePlatformAdmin(ctx: Ctx) {
  const userId = await requireUserId(ctx);
  const staffMember = await ctx.db
    .query("staff")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.eq(q.field("role"), "platform_admin"))
    .filter((q) => q.eq(q.field("status"), "active"))
    .first();

  if (!staffMember) {
    throw new AuthzError("Platform administrator access is required.", "FORBIDDEN");
  }

  return staffMember;
}

export function canAccessStore(staffMember: Doc<"staff">, storeId: Id<"stores">) {
  if (staffMember.role === "owner" || staffMember.role === "platform_admin") {
    return true;
  }

  return staffMember.storeIds.some((assignedStoreId) => assignedStoreId === storeId);
}

export function canAssignStores(staffMember: Doc<"staff">, storeIds: Id<"stores">[]) {
  return storeIds.every((storeId) => canAccessStore(staffMember, storeId));
}

export function canManageStaffRole(actor: Doc<"staff">, targetRole: Doc<"staff">["role"]) {
  if (actor.role === "owner") {
    return targetRole !== "platform_admin";
  }

  if (actor.role === "manager") {
    return targetRole === "cashier" || targetRole === "kitchen";
  }

  return false;
}
