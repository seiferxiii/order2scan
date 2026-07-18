# Scan2Order MVP Checklist

Source PRD: [Scan2Order PRD.md](./Scan2Order%20PRD.md)  
Status: Draft implementation checklist  
Target: MVP for Philippine restaurant QR ordering

---

## 0. Project Setup

- [ ] Confirm app environments for local, staging, and production.
- [ ] Configure required environment variables for Next.js and Convex.
- [ ] Verify Convex Auth is wired for staff-only authentication.
- [ ] Define deployment targets for web frontend and Convex backend.
- [ ] Add baseline scripts for development, linting, type checking, and build verification.
- [ ] Confirm mobile-first responsive behavior is part of every feature acceptance check.
- [ ] Add seed/demo data for one merchant, one store, sample tables, categories, menu items, and orders.

Acceptance criteria:

- [ ] A developer can run the app locally from a clean checkout.
- [ ] Frontend and backend type checks pass.
- [ ] Demo merchant data can be reset safely.

---

## 1. Multi-tenant Data Foundation

- [ ] Model `merchants`.
- [ ] Model `stores`.
- [ ] Model `staff`.
- [ ] Model `roles`.
- [ ] Model `permissions`.
- [ ] Model `tables`.
- [ ] Model `tableSessions`.
- [ ] Model `categories`.
- [ ] Model `menuItems`.
- [ ] Model `modifierGroups`.
- [ ] Model `modifierOptions`.
- [ ] Model `variants`.
- [ ] Model `orders`.
- [ ] Model `orderItems`.
- [ ] Model `payments`.
- [ ] Model `subscriptions`.
- [ ] Model `auditLogs`.
- [ ] Model `activityLogs`.
- [ ] Model `settings`.
- [ ] Model `notifications`.
- [ ] Add indexes for merchant, store, table, session, order status, and created date queries.
- [ ] Ensure every tenant-owned record includes `merchantId`.
- [ ] Ensure store-scoped records include `storeId`.
- [ ] Add server-side authorization helpers for tenant isolation.

Acceptance criteria:

- [ ] A staff user can only access records for their merchant.
- [ ] Customer-facing table sessions cannot expose internal database IDs.
- [ ] Common dashboard queries are backed by appropriate indexes.

---

## 2. Staff Authentication and RBAC

- [ ] Implement staff sign in with Convex Auth.
- [ ] Implement staff sign out.
- [ ] Create role definitions for Owner, Manager, Cashier, Kitchen, and Platform Administrator.
- [ ] Define permissions for dashboard, store management, staff management, table management, menu management, kitchen, cashier, reports, subscriptions, and platform admin.
- [ ] Add route protection for private dashboard screens.
- [ ] Add backend permission checks on all protected mutations and queries.
- [ ] Add unauthorized and forbidden states in the frontend.

Acceptance criteria:

- [ ] Anonymous customers can access only public ordering pages.
- [ ] Kitchen staff cannot access cashier-only actions.
- [ ] Cashiers cannot edit merchant subscription settings.
- [ ] Owners can manage all merchant-level resources.

---

## 3. Merchant Onboarding

- [ ] Build merchant signup flow.
- [ ] Capture merchant name, owner profile, contact details, and initial subscription status.
- [ ] Create first store during onboarding.
- [ ] Allow owner to set store slug.
- [ ] Validate store slug uniqueness.
- [ ] Create default settings for currency, timezone, order numbering, and receipt formatting.
- [ ] Redirect completed onboarding users to the merchant dashboard.

Acceptance criteria:

- [ ] A new owner can create a merchant and first store without manual database work.
- [ ] Duplicate slugs are rejected with a clear error.
- [ ] Onboarding creates all required default records.

---

## 4. Store Management

- [ ] Build store list screen.
- [ ] Build create store form.
- [ ] Build edit store form.
- [ ] Support store archive.
- [ ] Capture store name, logo, address, contact number, and business hours.
- [ ] Add branch limit checks based on subscription tier.
- [ ] Hide archived stores from normal operational views.

Acceptance criteria:

- [ ] Owners and managers can create and edit stores.
- [ ] Archived stores do not appear in customer QR flows.
- [ ] Subscription limits prevent extra stores unless allowed.

---

## 5. Staff Management

- [ ] Build staff list screen.
- [ ] Build invite staff flow.
- [ ] Assign staff role and store access.
- [ ] Edit staff role and status.
- [ ] Disable staff access.
- [ ] Track staff activity in audit logs.
- [ ] Add future-safe role placeholders for Waiter and Inventory without exposing them in MVP workflows.

Acceptance criteria:

- [ ] Owners can invite and disable staff.
- [ ] Managers can manage allowed store staff if permitted.
- [ ] Disabled staff cannot access private screens or backend operations.

---

## 6. Table Management and QR Codes

- [ ] Build table list by store.
- [ ] Create table.
- [ ] Rename table.
- [ ] Disable table.
- [ ] Archive table.
- [ ] Generate cryptographically random table token.
- [ ] Generate customer QR URL in the format `/s/{storeSlug}/t/{tableToken}`.
- [ ] Render QR code preview.
- [ ] Add download QR as PNG.
- [ ] Add download QR as PDF.
- [ ] Add bulk print view for selected tables.
- [ ] Add table statuses: Available, Occupied, Pending Payment, Disabled.
- [ ] Add subscription table limit checks.

Acceptance criteria:

- [ ] QR URLs never expose database IDs.
- [ ] Disabled and archived tables cannot start new customer sessions.
- [ ] A cashier can see live table status changes.

---

## 7. Menu Builder

- [ ] Build category management.
- [ ] Support category ordering.
- [ ] Build menu item management.
- [ ] Capture name, description, price, image, SKU, preparation time, and availability.
- [ ] Support item statuses: Available, Sold Out, Hidden.
- [ ] Build variant management for item sizes or options.
- [ ] Build modifier group management.
- [ ] Build modifier option management.
- [ ] Support modifier rules such as required, optional, min selections, and max selections.
- [ ] Validate prices and option selection rules server-side.
- [ ] Add image upload or image URL handling based on chosen storage approach.

Acceptance criteria:

- [ ] Customers only see available, non-hidden menu items.
- [ ] Sold out items remain visible only if product rules allow it and cannot be ordered.
- [ ] Cart price calculation includes base item, variants, modifiers, and quantity.

---

## 8. Anonymous Customer Sessions

- [ ] Build public route for `/s/{storeSlug}/t/{tableToken}`.
- [ ] Resolve merchant, store, and table from slug and token.
- [ ] Create table session on first valid QR scan.
- [ ] Resume active session on repeated scans.
- [ ] Store session ID in a signed or otherwise secure client session mechanism.
- [ ] Track `startedAt`, `lastActivityAt`, `expiresAt`, and `status`.
- [ ] Automatically expire inactive sessions.
- [ ] Close sessions after payment or table clear.
- [ ] Add invalid QR, disabled table, archived store, and expired session states.

Acceptance criteria:

- [ ] Customers do not need accounts, email, or mobile numbers.
- [ ] A valid QR scan opens the correct store and table menu.
- [ ] Expired or closed sessions cannot submit new orders.

---

## 9. Customer Ordering

- [ ] Build mobile-first menu browsing experience.
- [ ] Show categories, items, images, prices, and availability.
- [ ] Build item detail view.
- [ ] Add item to cart.
- [ ] Update item quantity.
- [ ] Select variants and modifiers.
- [ ] Add special instructions.
- [ ] Validate cart before checkout.
- [ ] Submit order with Pay at Cashier as MVP payment method.
- [ ] Generate customer-visible order number.
- [ ] Show order confirmation.
- [ ] Show realtime order status.
- [ ] Preserve cart during page refresh where appropriate.

Acceptance criteria:

- [ ] Customer can submit an order from a phone without login.
- [ ] Submitted orders appear in kitchen display instantly.
- [ ] Customer status updates when staff changes order state.

---

## 10. Order Lifecycle

- [ ] Implement order states: Draft, Submitted, Accepted, Preparing, Ready, Served, Paid, Closed.
- [ ] Implement cancellation while preserving order history.
- [ ] Add valid state transition rules.
- [ ] Add audit/activity logs for order changes.
- [ ] Separate order records from payment records.
- [ ] Support multiple payments per order at the data model level.
- [ ] Calculate order totals server-side.
- [ ] Prevent customer-side price tampering.

Acceptance criteria:

- [ ] Invalid order state transitions are rejected.
- [ ] Cancelled orders remain visible in history.
- [ ] Order totals are calculated by trusted backend logic.

---

## 11. Kitchen Display System

- [ ] Build kitchen display route.
- [ ] Create realtime Kanban columns: Pending, Accepted, Preparing, Ready, Completed.
- [ ] Show ticket order number, table, items, notes, and elapsed time.
- [ ] Add Accept action.
- [ ] Add Preparing action.
- [ ] Add Ready action.
- [ ] Add Complete action.
- [ ] Play sound notification on new order.
- [ ] Add visual unread/new order state.
- [ ] Filter kitchen display by store.

Acceptance criteria:

- [ ] New orders appear without polling or page refresh.
- [ ] Kitchen actions update customer and cashier views in realtime.
- [ ] Elapsed time continues to update while ticket is active.

---

## 12. Cashier Dashboard

- [ ] Build cashier floor/table view.
- [ ] Show table status, running bill, and order count.
- [ ] View table bill.
- [ ] Add manual items.
- [ ] Apply discount.
- [ ] Receive payment.
- [ ] Support Cash payment.
- [ ] Support GCash payment record.
- [ ] Support Maya payment record.
- [ ] Support Card payment record.
- [ ] Print receipt or generate printable receipt view.
- [ ] Close table.
- [ ] Mark session as closed after table close.
- [ ] Exclude split bill from MVP.

Acceptance criteria:

- [ ] Cashier can settle a table and close the session.
- [ ] Closed tables return to Available status.
- [ ] Payments are recorded separately from orders.

---

## 13. Reporting

- [ ] Build daily sales report.
- [ ] Build weekly sales report.
- [ ] Build monthly sales report.
- [ ] Build top selling items report.
- [ ] Build orders by hour report.
- [ ] Build average ticket size metric.
- [ ] Build table turnover metric.
- [ ] Build average kitchen preparation time metric.
- [ ] Build average order completion time metric.
- [ ] Add CSV export.
- [ ] Add Excel export.
- [ ] Add PDF export.
- [ ] Scope reports by merchant and store.

Acceptance criteria:

- [ ] Reports only include paid or otherwise eligible orders according to business rules.
- [ ] Exports match the filtered report data shown on screen.
- [ ] Store managers cannot see stores outside their assigned access.

---

## 14. Subscription and Usage Limits

- [ ] Implement subscription plans: Free Trial, Starter, Growth, Enterprise.
- [ ] Add trial start and end dates.
- [ ] Track plan limits for stores, tables, staff, and add-ons.
- [ ] Add manual subscription management for MVP.
- [ ] Show subscription status on merchant dashboard.
- [ ] Enforce usage limits on store creation.
- [ ] Enforce usage limits on table creation.
- [ ] Enforce usage limits on staff invites.
- [ ] Add platform admin controls for plan changes.
- [ ] Add warnings before limits are reached.

Acceptance criteria:

- [ ] Free trial supports 1 store, 5 tables, and unlimited orders.
- [ ] Starter supports 1 store, 10 tables, unlimited menu, kitchen display, and cashier dashboard.
- [ ] Growth supports 3 stores, 50 tables, reports, and multi-staff.
- [ ] Enterprise can support custom unlimited settings.

---

## 15. Merchant Dashboard

- [ ] Show today's sales.
- [ ] Show active orders.
- [ ] Show active tables.
- [ ] Show popular items.
- [ ] Show subscription status.
- [ ] Show revenue trends.
- [ ] Add store selector where applicable.
- [ ] Add empty states for new merchants.
- [ ] Add realtime updates for active operational metrics.

Acceptance criteria:

- [ ] Dashboard reflects new orders and table state changes without manual refresh.
- [ ] Metrics respect merchant and store access.
- [ ] New merchants see useful setup prompts instead of empty broken widgets.

---

## 16. Platform Administration

- [ ] Build platform admin sign-in access rules.
- [ ] Build merchant list.
- [ ] View merchant details.
- [ ] Update merchant subscription.
- [ ] View active stores.
- [ ] View platform analytics.
- [ ] Add support notes or support status tracking.
- [ ] Add audit logs for platform admin actions.

Acceptance criteria:

- [ ] Platform administrators can manage merchants without joining tenant staff.
- [ ] Platform admin actions are auditable.
- [ ] Tenant staff cannot access platform admin routes.

---

## 17. Realtime Events and Notifications

- [ ] Emit or derive realtime updates for Order Created.
- [ ] Emit or derive realtime updates for Order Accepted.
- [ ] Emit or derive realtime updates for Preparing.
- [ ] Emit or derive realtime updates for Ready.
- [ ] Emit or derive realtime updates for Payment Received.
- [ ] Emit or derive realtime updates for Menu Updated.
- [ ] Emit or derive realtime updates for Item Sold Out.
- [ ] Emit or derive realtime updates for Table Cleared.
- [ ] Add notification records where persistence is useful.
- [ ] Avoid polling for operational dashboards.

Acceptance criteria:

- [ ] Kitchen, cashier, merchant dashboard, and customer status screens update through Convex realtime data.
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

