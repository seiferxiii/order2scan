# Scan2Order

Scan2Order is a multi-tenant QR ordering and restaurant operations platform for Philippine restaurants, cafes, food parks, milk tea shops, and karinderyas.

Customers scan a table QR code, browse the menu, add items to a cart, submit an order, and track order status without installing an app or creating an account. Restaurant staff use authenticated realtime dashboards for merchant setup, menu and table management, kitchen tickets, cashier workflows, reports, subscriptions, and platform administration.

## Product Scope

The MVP focuses on replacing handwritten table ordering with a lightweight Restaurant OS:

- Public QR ordering at `/order?storeSlug={storeSlug}&tableToken={tableToken}`
- Anonymous customer table sessions with secure table tokens
- Staff-only authentication with Convex Auth
- Role-based access for owner, manager, cashier, kitchen, and platform admin workflows
- Merchant onboarding with first-store setup
- Store, staff, table, QR code, and menu management
- Realtime kitchen display system
- Cashier floor, bill, manual item, payment, discount, and table close flows
- Subscription plan limits for stores, tables, and staff
- Reports and CSV exports
- Seed/demo data for local development

For product details, see [docs/Scan2Order PRD.md](docs/Scan2Order%20PRD.md) and [docs/Scan2Order MVP Checklist.md](docs/Scan2Order%20MVP%20Checklist.md).

## Tech Stack

- Monorepo: Turborepo
- Package manager: Yarn 1
- Frontend: Next.js, React, TypeScript
- Backend: Convex
- Auth: Convex Auth
- UI: shared `@repo/ui` package with shadcn/Radix-style components
- Tooling: oxlint, oxfmt, TypeScript

## Repository Layout

```text
apps/web/                    Next.js application
packages/backend/convex/      Convex schema, auth, and functions
packages/backend/convex/scan2order/
                              Scan2Order domain modules
packages/ui/                  Shared UI components and styles
packages/typescript-config/   Shared TypeScript configs
docs/                         Product requirements and MVP checklist
scripts/                      Audits and deployment helpers
```

## Prerequisites

- Node.js 18 or newer
- Yarn 1.22.x
- Convex project/deployment
- `portless` for the web dev server

Install `portless` globally if it is not already available:

```bash
npm install -g portless
```

## Environment Variables

Create local environment files for the web app and Convex deployment.

`apps/web/.env`

```bash
NEXT_PUBLIC_CONVEX_URL=https://<your-convex-deployment>.convex.cloud
```

Coolify/production builds also expect:

```bash
NEXT_PUBLIC_CONVEX_URL=https://<your-convex-prod>.convex.cloud
NEXT_PUBLIC_SITE_URL=https://app.yourdomain.com
```

Convex Auth uses `CONVEX_SITE_URL` in `packages/backend/convex/auth.config.ts`, so set it in the Convex deployment environment for the site domain that handles auth callbacks.

## Local Development

Install dependencies:

```bash
yarn install
```

Start the full monorepo dev environment:

```bash
yarn dev
```

Start only the web app:

```bash
yarn dev -F web
```

Start only Convex:

```bash
yarn workspace @repo/backend dev
```

Open the local web URL printed by `portless` or Next.js. The private staff routes require Convex Auth; the public customer ordering route expects a valid store slug and table token generated through table management or seed data.

## Demo Data

The backend includes a resettable demo dataset:

```bash
cd packages/backend
npx convex run scan2order/seed:resetDemoData
```

The seed creates a demo merchant, store, tables, categories, menu items, orders, roles, permissions, and staff records. Demo staff emails are defined in `packages/backend/convex/scan2order/seed.ts`.

## Main App Surfaces

- `/` - product entry point
- `/dashboard` - merchant overview
- `/stores` - branch/store management
- `/staff` - staff invitations, roles, and access
- `/tables` - table lifecycle and QR generation
- `/menu` - categories, menu items, variants, modifiers, and image upload
- `/kitchen` - realtime kitchen display
- `/cashier` - floor view, bills, manual items, payments, and table closing
- `/reports` - report generation and CSV export
- `/subscriptions` - merchant subscription management
- `/platform` - platform administration
- `/order` - public anonymous customer ordering
- `/accept-invite` - staff invite acceptance
- `/sign-in`, `/sign-up`, `/forgot-password` - staff auth flows

## Verification

Run the full project check:

```bash
yarn check
```

Individual checks are also available:

```bash
yarn lint
yarn typecheck
yarn build
yarn rbac:audit
```

`yarn check` runs the RBAC audit, linting, type checking, and production build through Turborepo.

## Deployment

The repo includes Coolify-oriented deployment files:

- `Dockerfile.coolify.next`
- `docker-compose.coolify.yml`
- `README_COOLIFY_SETUP.md`

For Coolify, use Docker Compose, set the required public Convex/site variables, and point the web service domain to port `3000`.

## Convex Notes

Scan2Order Convex code lives under `packages/backend/convex/scan2order`. Domain modules are split by workflow:

- `schema.ts` - data model and indexes
- `access.ts` - permissions and authorization helpers
- `sessions.ts` - anonymous table sessions
- `orders.ts` - order submission and lifecycle transitions
- `cashier.ts` - billing and payment workflows
- `menu.ts` - public menu and management mutations
- `tables.ts` - table and QR management
- `staff.ts` - invitations and role changes
- `stores.ts` - branch management
- `reports.ts` - report jobs and exports
- `seed.ts` - demo data reset

Before changing Convex code, read `packages/backend/convex/_generated/ai/guidelines.md` if it exists in the workspace. Project instructions require following those generated Convex guidelines over generic Convex assumptions.
