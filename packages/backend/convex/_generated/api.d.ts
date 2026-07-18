/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as http from "../http.js";
import type * as scan2order_access from "../scan2order/access.js";
import type * as scan2order_cashier from "../scan2order/cashier.js";
import type * as scan2order_dashboard from "../scan2order/dashboard.js";
import type * as scan2order_menu from "../scan2order/menu.js";
import type * as scan2order_onboarding from "../scan2order/onboarding.js";
import type * as scan2order_orders from "../scan2order/orders.js";
import type * as scan2order_plans from "../scan2order/plans.js";
import type * as scan2order_platform from "../scan2order/platform.js";
import type * as scan2order_reports from "../scan2order/reports.js";
import type * as scan2order_seed from "../scan2order/seed.js";
import type * as scan2order_sessions from "../scan2order/sessions.js";
import type * as scan2order_staff from "../scan2order/staff.js";
import type * as scan2order_stores from "../scan2order/stores.js";
import type * as scan2order_subscriptions from "../scan2order/subscriptions.js";
import type * as scan2order_tables from "../scan2order/tables.js";
import type * as scan2order_utils from "../scan2order/utils.js";
import type * as scan2order_validators from "../scan2order/validators.js";
import type * as tasks_mutations from "../tasks/mutations.js";
import type * as tasks_queries from "../tasks/queries.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  http: typeof http;
  "scan2order/access": typeof scan2order_access;
  "scan2order/cashier": typeof scan2order_cashier;
  "scan2order/dashboard": typeof scan2order_dashboard;
  "scan2order/menu": typeof scan2order_menu;
  "scan2order/onboarding": typeof scan2order_onboarding;
  "scan2order/orders": typeof scan2order_orders;
  "scan2order/plans": typeof scan2order_plans;
  "scan2order/platform": typeof scan2order_platform;
  "scan2order/reports": typeof scan2order_reports;
  "scan2order/seed": typeof scan2order_seed;
  "scan2order/sessions": typeof scan2order_sessions;
  "scan2order/staff": typeof scan2order_staff;
  "scan2order/stores": typeof scan2order_stores;
  "scan2order/subscriptions": typeof scan2order_subscriptions;
  "scan2order/tables": typeof scan2order_tables;
  "scan2order/utils": typeof scan2order_utils;
  "scan2order/validators": typeof scan2order_validators;
  "tasks/mutations": typeof tasks_mutations;
  "tasks/queries": typeof tasks_queries;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
