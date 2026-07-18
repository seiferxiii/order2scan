# Scan2Order MVP Checklist

Source PRD: [Scan2Order PRD.md](./Scan2Order%20PRD.md)  
Status: Draft implementation checklist  
Target: MVP for Philippine restaurant QR ordering

---

## 0. Project Setup

- [ ] Confirm app environments for local, staging, and production.
- [ ] Configure required environment variables for Next.js and Convex.
- [x] Verify Convex Auth is wired for staff-only authentication.
- [x] Define deployment targets for web frontend and Convex backend.
- [x] Add baseline scripts for development, linting, type checking, and build verification.
- [ ] Confirm mobile-first responsive behavior is part of every feature acceptance check.
- [ ] Add seed/demo data for one merchant, one store, sample tables, categories, menu items, and orders.

Acceptance criteria:

- [x] A developer can run the app locally from a clean checkout.
- [x] Frontend and backend type checks pass.
- [ ] Demo merchant data can be reset safely.

---

## 1. Multi-tenant Data Foundation

- [x] Model `merchants`.
- [x] Model `stores`.
- [x] Model `staff`.
- [x] Model `roles`.
- [x] Model `permissions`.
- [x] Model `tables`.
- [x] Model `tableSessions`.
- [x] Model `categories`.
- [x] Model `menuItems`.
- [x] Model `modifierGroups`.
- [x] Model `modifierOptions`.
- [x] Model `variants`.
- [x] Model `orders`.
- [x] Model `orderItems`.
- [x] Model `payments`.
- [x] Model `subscriptions`.
- [x] Model `auditLogs`.
- [x] Model `activityLogs`.
- [x] Model `settings`.
- [x] Model `notifications`.
- [x] Add indexes for merchant, store, table, session, order status, and created date queries.
- [x] Ensure every tenant-owned record includes `merchantId`.
- [x] Ensure store-scoped records include `storeId`.
- [x] Add server-side authorization helpers for tenant isolation.

Acceptance criteria:

- [ ] A staff user can only access records for their merchant.
- [ ] Customer-facing table sessions cannot expose internal database IDs.
- [ ] Common dashboard queries are backed by appropriate indexes.

---

## 2. Staff Authentication and RBAC

- [ ] Implement staff sign in with Convex Auth.
- [ ] Implement staff sign out.
- [x] Create role definitions for Owner, Manager, Cashier, Kitchen, and Platform Administrator.
- [x] Define permissions for dashboard, store management, staff management, table management, menu management, kitchen, cashier, reports, subscriptions, and platform admin.
- [x] Add route protection for private dashboard screens.
- [ ] Add backend permission checks on all protected mutations and queries.
- [x] Add unauthorized and forbidden states in the frontend.

Acceptance criteria:

- [ ] Anonymous customers can access only public ordering pages.
- [ ] Kitchen staff cannot access cashier-only actions.
- [ ] Cashiers cannot edit merchant subscription settings.
- [ ] Owners can manage all merchant-level resources.

---

## 3. Merchant Onboarding

- [ ] Build merchant signup flow.
- [x] Capture merchant name, owner profile, contact details, and initial subscription status.
- [x] Create first store during onboarding.
- [x] Allow owner to set store slug.
- [x] Validate store slug uniqueness.
- [x] Create default settings for currency, timezone, order numbering, and receipt formatting.
- [ ] Redirect completed onboarding users to the merchant dashboard.

Acceptance criteria:

- [ ] A new owner can create a merchant and first store without manual database work.
- [ ] Duplicate slugs are rejected with a clear error.
- [x] Onboarding creates all required default records.

---

## 4. Store Management

- [ ] Build store list screen.
- [ ] Build create store form.
- [ ] Build edit store form.
- [x] Support store archive.
- [x] Capture store name, logo, address, contact number, and business hours.
- [x] Add branch limit checks based on subscription tier.
- [x] Hide archived stores from normal operational views.

Acceptance criteria:

- [x] Owners and managers can create and edit stores.
- [x] Archived stores do not appear in customer QR flows.
- [x] Subscription limits prevent extra stores unless allowed.

---

## 5. Staff Management

- [ ] Build staff list screen.
- [ ] Build invite staff flow.
- [x] Assign staff role and store access.
- [x] Edit staff role and status.
- [x] Disable staff access.
- [x] Track staff activity in audit logs.
- [ ] Add future-safe role placeholders for Waiter and Inventory without exposing them in MVP workflows.

Acceptance criteria:

- [x] Owners can invite and disable staff.
- [ ] Managers can manage allowed store staff if permitted.
- [x] Disabled staff cannot access private screens or backend operations.

---

## 6. Table Management and QR Codes

- [ ] Build table list by store.
- [x] Create table.
- [x] Rename table.
- [x] Disable table.
- [x] Archive table.
- [x] Generate cryptographically random table token.
- [x] Generate customer QR URL in the static export-safe format `/order?storeSlug={storeSlug}&tableToken={tableToken}`.
- [ ] Render QR code preview.
- [ ] Add download QR as PNG.
- [ ] Add download QR as PDF.
- [ ] Add bulk print view for selected tables.
- [x] Add table statuses: Available, Occupied, Pending Payment, Disabled.
- [x] Add subscription table limit checks.

Acceptance criteria:

- [x] QR URLs never expose database IDs.
- [x] Disabled and archived tables cannot start new customer sessions.
- [ ] A cashier can see live table status changes.

---

## 7. Menu Builder

- [x] Build category management.
- [x] Support category ordering.
- [x] Build menu item management.
- [x] Capture name, description, price, image, SKU, preparation time, and availability.
- [x] Support item statuses: Available, Sold Out, Hidden.
- [x] Build variant management for item sizes or options.
- [x] Build modifier group management.
- [x] Build modifier option management.
- [x] Support modifier rules such as required, optional, min selections, and max selections.
- [x] Validate prices and option selection rules server-side.
- [ ] Add image upload or image URL handling based on chosen storage approach.

Acceptance criteria:

- [x] Customers only see available, non-hidden menu items.
- [x] Sold out items remain visible only if product rules allow it and cannot be ordered.
- [x] Cart price calculation includes base item, variants, modifiers, and quantity.

---

## 8. Anonymous Customer Sessions

- [x] Build public route for `/order?storeSlug={storeSlug}&tableToken={tableToken}`.
- [x] Resolve merchant, store, and table from slug and token.
- [x] Create table session on first valid QR scan.
- [x] Resume active session on repeated scans.
- [x] Store session ID in a signed or otherwise secure client session mechanism.
- [x] Track `startedAt`, `lastActivityAt`, `expiresAt`, and `status`.
- [ ] Automatically expire inactive sessions.
- [ ] Close sessions after payment or table clear.
- [x] Add invalid QR, disabled table, archived store, and expired session states.

Acceptance criteria:

- [x] Customers do not need accounts, email, or mobile numbers.
- [x] A valid QR scan opens the correct store and table menu.
- [x] Expired or closed sessions cannot submit new orders.

---

## 9. Customer Ordering

- [x] Build mobile-first menu browsing experience.
- [x] Show categories, items, images, prices, and availability.
- [x] Build item detail view.
- [x] Add item to cart.
- [x] Update item quantity.
- [x] Select variants and modifiers.
- [x] Add special instructions.
- [x] Validate cart before checkout.
- [x] Submit order with Pay at Cashier as MVP payment method.
- [x] Generate customer-visible order number.
- [x] Show order confirmation.
- [x] Show realtime order status.
- [x] Preserve cart during page refresh where appropriate.

Acceptance criteria:

- [x] Customer can submit an order from a phone without login.
- [x] Submitted orders appear in kitchen display instantly.
- [x] Customer status updates when staff changes order state.

---

## 10. Order Lifecycle

- [x] Implement order states: Draft, Submitted, Accepted, Preparing, Ready, Served, Paid, Closed.
- [x] Implement cancellation while preserving order history.
- [x] Add valid state transition rules.
- [x] Add audit/activity logs for order changes.
- [x] Separate order records from payment records.
- [x] Support multiple payments per order at the data model level.
- [x] Calculate order totals server-side.
- [x] Prevent customer-side price tampering.

Acceptance criteria:

- [x] Invalid order state transitions are rejected.
- [x] Cancelled orders remain visible in history.
- [x] Order totals are calculated by trusted backend logic.

---

## 11. Kitchen Display System

- [ ] Build kitchen display route.
- [ ] Create realtime Kanban columns: Pending, Accepted, Preparing, Ready, Completed.
- [ ] Show ticket order number, table, items, notes, and elapsed time.
- [x] Add Accept action.
- [x] Add Preparing action.
- [x] Add Ready action.
- [x] Add Complete action.
- [ ] Play sound notification on new order.
- [ ] Add visual unread/new order state.
- [x] Filter kitchen display by store.

Acceptance criteria:

- [x] New orders appear without polling or page refresh.
- [x] Kitchen actions update customer and cashier views in realtime.
- [ ] Elapsed time continues to update while ticket is active.

---

## 12. Cashier Dashboard

- [ ] Build cashier floor/table view.
- [x] Show table status, running bill, and order count.
- [x] View table bill.
- [x] Add manual items.
- [x] Apply discount.
- [x] Receive payment.
- [x] Support Cash payment.
- [x] Support GCash payment record.
- [x] Support Maya payment record.
- [x] Support Card payment record.
- [ ] Print receipt or generate printable receipt view.
- [x] Close table.
- [x] Mark session as closed after table close.
- [x] Exclude split bill from MVP.

Acceptance criteria:

- [x] Cashier can settle a table and close the session.
- [x] Closed tables return to Available status.
- [x] Payments are recorded separately from orders.

---

## 13. Reporting

- [x] Build daily sales report.
- [x] Build weekly sales report.
- [x] Build monthly sales report.
- [x] Build top selling items report.
- [x] Build orders by hour report.
- [x] Build average ticket size metric.
- [x] Build table turnover metric.
- [x] Build average kitchen preparation time metric.
- [x] Build average order completion time metric.
- [x] Generate reports in background jobs instead of calculating them on page load.
- [ ] Add CSV export.
- [ ] Add Excel export.
- [ ] Add PDF export.
- [x] Scope reports by merchant and store.

Acceptance criteria:

- [x] Reports only include paid or otherwise eligible orders according to business rules.
- [x] Export-ready rows match the generated report snapshot shown on screen.
- [x] Store managers cannot see stores outside their assigned access.

---

## 14. Subscription and Usage Limits

- [x] Implement subscription plans: Free Trial, Starter, Growth, Enterprise.
- [x] Add trial start and end dates.
- [x] Track plan limits for stores, tables, staff, and add-ons.
- [x] Add manual subscription management for MVP.
- [x] Show subscription status on merchant dashboard.
- [x] Enforce usage limits on store creation.
- [x] Enforce usage limits on table creation.
- [x] Enforce usage limits on staff invites.
- [x] Add platform admin controls for plan changes.
- [x] Add warnings before limits are reached.

Acceptance criteria:

- [x] Free trial supports 1 store, 5 tables, and unlimited orders.
- [x] Starter supports 1 store, 10 tables, unlimited menu, kitchen display, and cashier dashboard.
- [x] Growth supports 3 stores, 50 tables, reports, and multi-staff.
- [x] Enterprise can support custom unlimited settings.

---

## 15. Merchant Dashboard

- [x] Show today's sales.
- [x] Show active orders.
- [x] Show active tables.
- [x] Show popular items.
- [x] Show subscription status.
- [x] Show revenue trends.
- [x] Add store selector where applicable.
- [x] Add empty states for new merchants.
- [x] Add realtime updates for active operational metrics.

Acceptance criteria:

- [x] Dashboard reflects new orders and table state changes without manual refresh.
- [x] Metrics respect merchant and store access.
- [x] New merchants see useful setup prompts instead of empty broken widgets.

---

## 16. Platform Administration

- [x] Build platform admin sign-in access rules.
- [x] Build merchant list.
- [x] View merchant details.
- [x] Update merchant subscription.
- [x] View active stores.
- [x] View platform analytics.
- [x] Add support notes or support status tracking.
- [x] Add audit logs for platform admin actions.

Acceptance criteria:

- [x] Platform administrators can manage merchants without joining tenant staff.
- [x] Platform admin actions are auditable.
- [x] Tenant staff cannot access platform admin routes.

---

## 17. Realtime Events and Notifications

- [x] Emit or derive realtime updates for Order Created.
- [x] Emit or derive realtime updates for Order Accepted.
- [x] Emit or derive realtime updates for Preparing.
- [x] Emit or derive realtime updates for Ready.
- [x] Emit or derive realtime updates for Payment Received.
- [x] Emit or derive realtime updates for Menu Updated.
- [x] Emit or derive realtime updates for Item Sold Out.
- [x] Emit or derive realtime updates for Table Cleared.
- [x] Add notification records where persistence is useful.
- [x] Avoid polling for operational dashboards.

Acceptance criteria:

- [x] Kitchen, cashier, merchant dashboard, and customer status screens update through Convex realtime data.
- [ ] Staff can distinguish new orders from already-seen orders.

---

## 18. Security Hardening

- [ ] Enforce HTTPS in production.
- [ ] Verify tenant isolation on every backend query and mutation.
- [ ] Enforce RBAC server-side.
- [ ] Use random table tokens.
- [ ] Avoid exposing database IDs in public URLs.
- [ ] Validate all mutation inputs server-side.
- [ ] Add rate limiting for public order/session actions.
- [ ] Sign or secure anonymous session identifiers.
- [ ] Add audit logs for sensitive actions.
- [ ] Prepare webhook security pattern even if online payments are future scope.
- [ ] Review OWASP basics for forms, auth, session handling, and output rendering.

Acceptance criteria:

- [ ] Public customer routes cannot access another merchant's private data.
- [ ] Staff cannot escalate privileges through client-side changes.
- [ ] Rejected requests return safe errors without leaking internals.

---

## 19. Performance and Reliability

- [ ] Keep initial page load under 2 seconds for target devices and networks.
- [ ] Keep QR scan to menu under 1 second on broadband.
- [ ] Keep realtime operational updates under 500 ms where practical.
- [ ] Optimize customer ordering pages for mobile.
- [ ] Add loading states for all network-backed screens.
- [ ] Add error states and retry paths for public ordering.
- [ ] Add offline-tolerant behavior for cart or page refresh scenarios.
- [ ] Add basic monitoring/logging for production.

Acceptance criteria:

- [ ] Customer ordering remains usable on common mobile screen sizes.
- [ ] Operational dashboards recover gracefully from reconnects.
- [ ] Production errors can be traced to merchant, store, route, and operation where appropriate.

---

## 20. Testing Checklist

- [ ] Unit test pricing calculations.
- [ ] Unit test order state transitions.
- [ ] Unit test subscription limit checks.
- [ ] Unit test permission helpers.
- [ ] Integration test merchant onboarding.
- [ ] Integration test table QR session creation.
- [ ] Integration test customer order submission.
- [ ] Integration test kitchen status updates.
- [ ] Integration test cashier payment and close table flow.
- [ ] Integration test report calculations.
- [ ] End-to-end test customer journey from QR scan to submitted order.
- [ ] End-to-end test kitchen receives and completes order.
- [ ] End-to-end test cashier settles and closes table.
- [ ] End-to-end test role restrictions.
- [ ] Regression test mobile layouts.

Acceptance criteria:

- [ ] Critical customer, kitchen, and cashier flows are covered before beta.
- [ ] Security-sensitive authorization logic has backend tests.
- [ ] Test data does not depend on production records.

---

## 21. Beta and Production Readiness

- [ ] Prepare beta merchant onboarding guide.
- [ ] Prepare table QR print guide.
- [ ] Prepare staff role guide.
- [ ] Prepare support process for beta restaurants.
- [ ] Verify production environment variables.
- [ ] Verify production Convex deployment.
- [ ] Verify frontend deployment.
- [ ] Verify domain and HTTPS.
- [ ] Verify QR URLs work on real phones.
- [ ] Run smoke test with one full restaurant workflow.
- [ ] Check privacy and data retention expectations.
- [ ] Create launch rollback plan.

Acceptance criteria:

- [ ] A pilot restaurant can onboard, print QR codes, accept orders, prepare orders, collect payment, and close tables.
- [ ] The team can diagnose and recover from common production issues.

---

## 22. Explicit MVP Exclusions

- [ ] Do not build customer accounts.
- [ ] Do not build loyalty programs.
- [ ] Do not build online reservations.
- [ ] Do not build delivery integrations.
- [ ] Do not build split billing.
- [ ] Do not build AI analytics.
- [ ] Do not build multi-language menus.
- [ ] Do not build accounting integrations.
- [ ] Do not build franchise management.
- [ ] Do not build live QRPH, GCash, Maya, or card payment integrations for customer checkout.

Acceptance criteria:

- [ ] Excluded features are not blocking the Pay at Cashier MVP workflow.
- [ ] Future features have clear placeholders only where useful.

---

## 23. Suggested Sprint Breakdown

### Sprint 1: Foundation

- [ ] Authentication.
- [ ] Merchant onboarding.
- [ ] Store management.
- [ ] Multi-tenant schema and authorization foundation.

### Sprint 2: Tables and Menu

- [ ] Table management.
- [ ] QR generation.
- [ ] Menu builder.
- [ ] Subscription limit checks for tables and stores.

### Sprint 3: Customer Ordering

- [ ] Public QR route.
- [ ] Anonymous table sessions.
- [ ] Menu browsing.
- [ ] Cart.
- [ ] Order submission.

### Sprint 4: Operations

- [ ] Kitchen Display System.
- [ ] Cashier Dashboard.
- [ ] Realtime order updates.
- [ ] Payment recording and table close flow.

### Sprint 5: Business Controls

- [ ] Merchant dashboard metrics.
- [ ] Reports.
- [ ] Manual subscription management.
- [ ] Usage limits.

### Sprint 6: Launch Hardening

- [ ] Security hardening.
- [ ] Performance optimization.
- [ ] Mobile QA.
- [ ] Beta testing.
- [ ] Production deployment.
