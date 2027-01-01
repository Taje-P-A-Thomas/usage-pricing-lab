# Usage Pricing Lab

![CI](https://github.com/Taje-P-A-Thomas/usage-pricing-lab/actions/workflows/ci.yml/badge.svg)

Price a base-plus-usage SaaS product and see what it really earns: MRR, margin, net revenue retention, LTV and CAC payback.

Designed and Developed by Tajé Pierre André Thomas.

**Live demo:** https://taje-saas-unit-economics.vercel.app  
**Portfolio pillar:** Ventures & Strategy  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

## Screenshots

![Overview: MRR split into base fees and usage, margin, retention and CAC payback](docs/screenshots/overview.jpg)
_Overview: MRR split into base fees and usage, margin, retention and CAC payback._

![Pricing: plans with base fee, included units and overage, and where customers should switch](docs/screenshots/pricing.jpg)
_Pricing: plans with base fee, included units and overage, and where customers should switch._

![Your account: details, data download as JSON or CSV, and recent activity](docs/screenshots/account.jpg)
_Your account: details, data download as JSON or CSV, and recent activity._

## The problem

Usage-based pricing is hard to get right: a plan that looks good on paper can leave customers overpaying or the business under-earning.

## What it does

Design tiers with a monthly base fee, included units and overage pricing, log customers and their usage, see live MRR, margin and net revenue retention, test a new price list against real usage and project 36 months ahead.

- Tier editor with break-even usage between plans
- Customer usage log with automatic invoices and margin
- Actual MRR split into base fees and usage, with NRR and churn
- Reprice test against another price list
- 36-month projection with LTV, CAC payback and cash

## Who it's for

SaaS founders, product managers and finance teams.

## How it works

Each tier combines a monthly base fee, included units and overage pricing, and the editor shows the usage at which one plan becomes cheaper than another. Logged customer usage turns into invoices automatically, giving actual MRR split into base fees and usage, margin, net revenue retention and churn. A reprice test runs the same usage against another price list, and a 36-month projection shows LTV, CAC payback and cash.

## Built with

| | |
|---|---|
| **Languages** | JavaScript (JSX), SQL, CSS |
| **Tools** | Next.js 15 (App Router), React 19, Server Actions, Route Handlers, Neon Postgres (pg), shared @pillar/core package (sign-in, database, SVG charts), Vercel, pricing engine, SVG charts |
| **Architecture** | Browser → Next.js 15 App Router on Vercel (React Server Components and Server Actions) → pricing engine, invoicing and 36-month projection → shared core: hashed cookie session tokens, scrypt-hashed passwords, activity log and owner view → Neon Postgres (own table prefix) |

## Accessibility and quality

- Every field has a name a screen reader reads out, including the fields inside tables.
- A "Skip to content" link, a clear keyboard focus ring, and dialogs that keep focus inside until you close them.
- Text colours meet contrast guidelines, and buttons are at least 40 px tall on phones.
- Loading, error and "page not found" screens, so nothing ever shows a blank page.
- A share image and preview text for links posted in chats and social apps.
- Security headers (HSTS, no-sniff, frame and referrer rules) on every response.

## Accounts, owner view and your data

- **Accounts.** Email and password sign-up (scrypt with a salt per password), or one tap on the shared demo account. The session cookie holds a random 32-byte token and the database keeps only its SHA-256 hash; sessions last 30 days. Wrong passwords are limited per email (5) and per address (20) in 15 minutes, counted in Postgres.
- **Your records only.** Every API route needs a signed-in account and looks records up together with the account's id, so nobody can read or change someone else's rows (a test checks every route for this).
- **Your account** (`/account`): change your name, download everything you saved (one JSON file, or a CSV per table), see your recent activity, sign out other devices, or delete the account and all its data.
- **Owner view** (`/admin`): accounts with their role, records and last visit, recent activity across the app, rows per table and data-health checks (database response time, demo freshness, old sessions, sign-in lockouts). Owners can change roles. The demo account sees a read-only version with every other person's name and email hidden.
- **Activity log.** Every sign-in, sign-out and change through the API is written to `ue_activity` (what and when, never passwords, tokens or form contents). The newest 500 entries per account are kept, for 90 days.
- **When the database is away,** the sign-in page and every save say so plainly instead of failing silently, and requests time out after 25 seconds with a clear message.

### Colour

One primary button colour (the brand, solid, with white text at 4.5:1 contrast or better), green only for done or confirmed, amber for pending or needs a look, red only for errors and delete buttons, and calm white or grey for everything else. A test checks every brand colour against these rules.

### Data model

Shared tables: `ue_users` (email, name, password hash, `role` = member or owner, last seen), `ue_sessions` (token hash, expiry), `ue_login_attempts` and `ue_activity`. This app's own tables, each tied to an account:

| Table | Holds |
|---|---|
| `ue_models` | Pricing models |
| `ue_plans` | Plans |
| `ue_customers` | Customers |
| `ue_usage` | Monthly usage |

### API

| Method | Path | Who |
|---|---|---|
| GET, POST | `/api/customers` | signed in, own records only |
| PATCH, DELETE | `/api/customers/:id` | signed in, own records only |
| GET | `/api/health` | public |
| GET | `/api/metrics` | signed in, own records only |
| GET, POST | `/api/models` | signed in, own records only |
| PATCH, DELETE | `/api/models/:id` | signed in, own records only |
| POST | `/api/plans` | signed in, own records only |
| PATCH, DELETE | `/api/plans/:id` | signed in, own records only |
| POST | `/api/usage` | signed in, own records only |
| DELETE | `/api/usage/:id` | signed in, own records only |
| GET | `/api/account/export?format=json` or `?format=csv&table=<name>` | signed in, own records only |

## Outcome

A concept with fictional customers and figures. It shows how I'd set and check SaaS pricing before launch.

## Checks

`npm run lint`, `npm run format:check`, `npm run typecheck` (JSDoc type check) and `npm test` (unit tests of the calculations and of sign-in) run anywhere.
`npm run build && npm run test:smoke` starts the app against a Postgres `DATABASE_URL` and opens every page.
GitHub Actions runs all of these on every push.

## Run it on your own computer

You need Node.js 20 or newer and a Postgres database (a free Neon one works).

```bash
npm install
cp .env.example .env.local    # then put your connection string in it
npx next dev -p 3107
```

Open http://localhost:3107 and press **Explore the demo account**. The app creates its own tables on first use and builds the demo account the first time someone opens it.

## Deploy on Vercel + Neon

1. In Neon, create a project, press **Connect**, turn on **Connection pooling** and copy the connection string (the host has `-pooler` in it).
2. In Vercel, import this repository as a new project. Leave **Root Directory** empty; Next.js is detected automatically.
3. Add one environment variable, `DATABASE_URL`, with the Neon string, and deploy.

Sign-in uses the database, so no other key is needed. Optionally, set `ADMIN_EMAILS` (comma-separated account emails) to choose who gets the owner view. Optionally, set `ADMIN_EMAILS` (comma-separated account emails) to choose who gets the owner view. The app's tables have their own prefix, so it can share a database with my other apps.

## Code layout

```
app/              pages, server actions and API routes (Next.js App Router)
components/       this app's React components
lib/              this app's logic and database helpers
packages/core/    shared core: sign-in, database helper, charts, formatting and styles
```

`packages/core` is the same small library all ten of my data and venture apps use, copied in so this repo stands alone.

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).
