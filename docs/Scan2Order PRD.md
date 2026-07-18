# Scan2Order.net

Version: 1.0  
Status: Ready for Development (MVP)  
Product Type: Multi-tenant SaaS  
Market: Philippines

---

# 1\. Executive Summary

Scan2Order.net is a cloud-native QR Ordering and Restaurant Operations platform designed specifically for Philippine restaurants, cafés, food parks, milk tea shops, and karinderyas.

Customers simply scan a QR code placed on their table, browse the digital menu, place orders, and monitor their order status—all without downloading an app or creating an account.

Restaurant staff receive orders instantly through dedicated Kitchen Display and Cashier dashboards powered by Convex's realtime synchronization.

The platform eliminates handwritten ordering, reduces operational mistakes, shortens waiting time, and provides restaurants with an affordable alternative to traditional POS systems.

The long-term vision is to evolve Scan2Order into a complete Restaurant Operating System (Restaurant OS).

---

# 2\. Vision

Become Southeast Asia's easiest restaurant operating system for SMEs.

---

# 3\. Mission

Empower restaurants to operate more efficiently through affordable cloud software that simplifies ordering, kitchen operations, billing, and restaurant management.

---

# 4\. Objectives

## Merchant

* Reduce operating costs  
* Eliminate handwritten ordering  
* Reduce order errors  
* Increase table turnover  
* Improve customer experience

## Customer

* Order in seconds  
* No app installation  
* No registration  
* Fast service

## Platform

* Recurring SaaS revenue  
* Multi-tenant architecture  
* Highly scalable  
* Low infrastructure costs

---

# 5\. User Types

## Anonymous Customer

Authentication Required: No

Capabilities

* Scan QR  
* Browse Menu  
* Add to Cart  
* Submit Orders  
* View Order Status

---

## Merchant Owner

Authentication Required: Yes

Capabilities

* Full platform access  
* Manage subscription  
* Manage branches  
* Reports  
* Staff  
* Menu  
* Tables

---

## Store Manager

Authentication Required: Yes

Capabilities

* Store management  
* Menu  
* Reports  
* Staff  
* Orders

---

## Cashier

Authentication Required: Yes

Capabilities

* View tables  
* Billing  
* Receive payments  
* Close tables

---

## Kitchen Staff

Authentication Required: Yes

Capabilities

* View incoming orders  
* Update order status

---

## Platform Administrator

Authentication Required: Yes

Capabilities

* Merchant management  
* Subscription management  
* Support  
* Platform analytics

---

# 6\. Authentication Model

## Customers

Customers never create accounts.

Customers never log in.

Customers never provide email or mobile numbers.

Instead, scanning a QR code automatically creates a temporary anonymous table session.

---

## Staff

Only restaurant personnel authenticate using Convex Auth.

Authentication protects operational features including:

* Dashboard  
* Reports  
* Kitchen  
* Cashier  
* Menu  
* Tables  
* Billing

---

# 7\. Customer Session Model

Every QR scan creates (or resumes) an active table session.

Customer

↓

Scan QR

↓

Anonymous Session

↓

Store

↓

Table

↓

Orders

Each session stores

* sessionId  
* merchantId  
* storeId  
* tableId  
* startedAt  
* lastActivityAt  
* expiresAt  
* status

Sessions automatically close when

* bill settled  
* table cleared  
* timeout reached

---

# 8\. Product Architecture

                   Scan2Order Platform

          ┌──────────────────────────────┐

          │         Convex Backend       │

          └──────────────────────────────┘

               ▲          ▲          ▲

        Merchant      Kitchen     Customer

        Dashboard      Display      Ordering

        (Private)     (Private)     (Public)

---

# 9\. Technology Stack

## Frontend

Next.js

* Static Export  
* Mobile-first  
* PWA Ready

---

## Backend

Convex

Responsibilities

* Database  
* Business Logic  
* Authentication  
* Realtime Sync  
* API

---

## Authentication

Convex Auth

---

## Payments (Subscription)

* Manual 

---

# 10\. Multi Tenant Architecture

Merchant

    ├── Store A

    │      ├── Tables

    │      ├── Menu

    │      └── Orders

    │

    ├── Store B

    │

    └── Store C

Every merchant owns

* stores  
* staff  
* menu  
* subscriptions  
* reports

---

# 11\. Functional Modules

---

# Module 1 — Merchant Dashboard

Displays

* Today's Sales  
* Active Orders  
* Active Tables  
* Popular Items  
* Subscription Status  
* Revenue Trends

---

# Module 2 — Store Management

Merchant can

* Create Store  
* Edit Store  
* Archive Store

Store Information

* Name  
* Logo  
* Address  
* Contact Number  
* Business Hours

---

# Module 3 — Staff Management

Roles

* Owner  
* Manager  
* Cashier  
* Kitchen

Future

* Waiter  
* Inventory

---

# Module 4 — Table Management

Merchant can

* Create Table  
* Rename Table  
* Disable Table  
* Archive Table

Every table has

* Name  
* QR Code  
* Status

Statuses

* Available  
* Occupied  
* Pending Payment  
* Disabled

---

QR Format

https://scan2order.net/order?storeSlug={storeSlug}&tableToken={tableToken}

Table token must be cryptographically random.

Never expose database IDs.

---

Actions

* Generate QR  
* Bulk Print  
* Download PNG  
* Download PDF

---

# Module 5 — Menu Builder

Categories

Unlimited

Items

Unlimited

Fields

* Name  
* Description  
* Price  
* Image  
* SKU  
* Preparation Time  
* Availability

Availability

* Available  
* Sold Out  
* Hidden

---

Variants

Example

* Small  
* Medium  
* Large

---

Modifier Groups

Examples

Choose Size

Choose Sugar

Choose Rice

Extra Toppings

Extra Sauce

---

# Module 6 — Customer Ordering

Customer scans QR.

Automatically identifies

* Merchant  
* Store  
* Table

Customer sees

* Categories  
* Items  
* Images  
* Prices  
* Availability

Cart supports

* Quantity  
* Modifiers  
* Special Instructions

Checkout

MVP

* Pay at Cashier

Future

* GCash  
* Maya  
* QRPH  
* Card

---

# Module 7 — Kitchen Display System

Realtime Kanban

Pending

↓

Accepted

↓

Preparing

↓

Ready

↓

Completed

Each ticket displays

* Order Number  
* Table  
* Items  
* Notes  
* Elapsed Time

Kitchen actions

* Accept  
* Preparing  
* Ready  
* Complete

Sound notification on new order.

---

# Module 8 — Cashier Dashboard

Displays

Restaurant floor

Each table shows

* Status  
* Running Bill  
* Order Count

Cashier may

* View Bill  
* Add Manual Items  
* Apply Discount  
* Receive Payment  
* Print Receipt  
* Close Table

Supported Payments

* Cash  
* GCash  
* Maya  
* Card

Future

* Split Bill

---

# Module 9 — Reporting

Reports

* Daily Sales  
* Weekly Sales  
* Monthly Sales  
* Top Selling Items  
* Orders by Hour  
* Average Ticket Size  
* Table Turnover

Exports

* CSV  
* Excel  
* PDF

---

# 12\. Order Lifecycle

Draft

↓

Submitted

↓

Accepted

↓

Preparing

↓

Ready

↓

Served

↓

Paid

↓

Closed

Cancelled orders remain in history.

---

# 13\. Payment Lifecycle

Unpaid

↓

Pending

↓

Paid

↓

Refunded

Orders and payments are separate entities.

One order may have multiple payments.

---

# 14\. Customer Journey

Sit

↓

Scan QR

↓

Browse Menu

↓

Add Items

↓

Submit Order

↓

Kitchen Receives

↓

Preparing

↓

Ready

↓

Eat

↓

Pay

↓

Leave

---

# 15\. Merchant Journey

Signup

↓

Create Store

↓

Create Tables

↓

Generate QR

↓

Upload Menu

↓

Invite Staff

↓

Open Restaurant

---

# 16\. Database Schema

merchants

stores

staff

roles

permissions

tables

tableSessions

categories

menuItems

modifierGroups

modifierOptions

variants

orders

orderItems

payments

subscriptions

auditLogs

activityLogs

settings

notifications

---

# 17\. Real-time Events

Convex pushes updates instantly.

Events

* Order Created  
* Order Accepted  
* Preparing  
* Ready  
* Payment Received  
* Menu Updated  
* Item Sold Out  
* Table Cleared

No polling required.

---

# 18\. Security

* HTTPS Only  
* Tenant Isolation  
* RBAC  
* Random QR Tokens  
* Audit Logs  
* Server-side Validation  
* Rate Limiting  
* Signed Sessions  
* Secure Webhooks

---

# 19\. Subscription Model

## Free Trial

14 Days

Includes

* 1 Store  
* 5 Tables  
* Unlimited Orders

---

## Starter

₱499/month

Includes

* 1 Store  
* 10 Tables  
* Unlimited Menu  
* Kitchen Display  
* Cashier Dashboard

---

## Growth

₱999/month

Includes

* 3 Stores  
* 50 Tables  
* Reports  
* Multi Staff

---

## Enterprise

Custom Pricing

Unlimited

---

## Add-ons

Additional Table

₱20/month

Additional Branch

₱299/month

Additional Staff

₱49/month

White Label

₱199/month

---

# 20\. Non-functional Requirements

Performance

* Initial page load under 2 seconds  
* QR scan to menu under 1 second on broadband  
* Realtime updates under 500 ms

Availability

* Target uptime: 99.9%

Scalability

* Support thousands of merchants  
* Support millions of orders

Security

* OWASP best practices  
* Encrypted communication  
* Server-side authorization

---

# 21\. Success Metrics

Merchant

* Trial to Paid Conversion  
* Monthly Churn  
* Active Merchants  
* Active Stores

Operations

* Average Kitchen Preparation Time  
* Average Order Completion Time  
* Table Turnover Time

Financial

* MRR  
* ARR  
* Average Revenue Per Merchant  
* CAC  
* LTV

---

# 22\. Development Roadmap

## Sprint 1

* Authentication  
* Merchant onboarding  
* Store management  
* Multi-tenant foundation

## Sprint 2

* Table management  
* QR generation  
* Menu builder

## Sprint 3

* Customer ordering  
* Shopping cart  
* Anonymous sessions

## Sprint 4

* Kitchen Display  
* Cashier Dashboard  
* Realtime order updates

## Sprint 5

* Reports  
* Subscription billing  
* Usage limits

## Sprint 6

* Security hardening  
* Performance optimization  
* Beta testing  
* Production deployment

---

# 23\. Future Roadmap

Phase 2

* QRPH Payments  
* Loyalty  
* Promotions  
* Reservations  
* Kitchen Printer

Phase 3

* Inventory  
* Purchase Orders  
* Supplier Management  
* Costing  
* CRM  
* Marketing

Phase 4

* Complete POS  
* Franchise Management  
* AI Analytics  
* AI Demand Forecasting  
* AI Menu Optimization  
* Delivery Integrations  
* Accounting Integrations  
* White Label Platform

---

# 24\. Product Principles

1. Customers are anonymous.  
2. Restaurant staff are authenticated.  
3. Every screen updates in realtime.  
4. Mobile-first experience.  
5. Multi-tenant by design.  
6. Secure by default.  
7. API-first architecture.  
8. Event-driven business logic.  
9. Offline-tolerant frontend.  
10. Designed to evolve into a complete Restaurant Operating System.

---

# 25\. Out of Scope (MVP)

The following features are intentionally excluded from the MVP:

* Loyalty programs  
* Customer accounts  
* Online reservations  
* Delivery integrations  
* Split billing  
* AI-powered analytics  
* Multi-language menus  
* Accounting integrations  
* Franchise management

These features are reserved for future phases after validating the core QR ordering workflow and achieving product-market fit.
