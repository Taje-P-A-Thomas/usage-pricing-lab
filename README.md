# Usage Pricing Lab

![CI](https://github.com/Taje-P-A-Thomas/usage-pricing-lab/actions/workflows/ci.yml/badge.svg)

Price a base-plus-usage SaaS product and see what it really earns: MRR, margin, net revenue retention, LTV and CAC payback.

**Live demo:** https://taje-saas-unit-economics.vercel.app  
**Portfolio pillar:** Ventures & Strategy  
**More of my work:** [all projects](https://github.com/Taje-P-A-Thomas?tab=repositories)

![Screenshot](docs/screenshot.jpg)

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
| **Architecture** | Browser → Next.js 15 App Router on Vercel (React Server Components and Server Actions) → pricing engine, invoicing and 36-month projection → shared core: cookie sessions with scrypt-hashed passwords → Neon Postgres (own table prefix) |

## Accessibility and quality

- Every field has a name a screen reader reads out, including the fields inside tables.
- A "Skip to content" link, a clear keyboard focus ring, and dialogs that keep focus inside until you close them.
- Text colours meet contrast guidelines, and buttons are at least 40 px tall on phones.
- Loading, error and "page not found" screens, so nothing ever shows a blank page.
- A share image and preview text for links posted in chats and social apps.
- Security headers (HSTS, no-sniff, frame and referrer rules) on every response.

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

Sign-in uses the database, so no other key is needed. The app's tables have their own prefix, so it can share a database with my other apps.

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
