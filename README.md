# LedgerFlow — Personal Finance Dashboard

A full-stack, production-quality **Personal Finance Dashboard** built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma ORM, PostgreSQL, Auth.js, Recharts, and Plaid.

---

## Features

- **Authentication & Isolation**: Email/password registration and login (`bcryptjs` + Auth.js JWT sessions), optional Google OAuth, password recovery flow, protected `/dashboard/*` routes, and strict user-level data isolation.
- **Plaid Bank Integration**: Server-side Plaid Link token generation, public token exchange, AES-256-GCM encrypted access token storage, cursor-based `/transactions/sync`, duplicate prevention via unique `plaidTransactionId`, and webhook signature verification.
- **Instant Demo Mode**: Pre-loads 3 sample bank accounts, 130+ transactions across 6 months, 14 categories, monthly budgets, and recurring subscriptions—isolated from real bank data.
- **Transaction Management**: Full CRUD, search, category/account/type/date filters, sorting, pagination, inline category overrides (saved as merchant rules), custom categories, and RFC-4180 CSV export.
- **Monthly Budgets & Alerts**: Category spending limits with real-time progress bars and threshold alerts (`SAFE`, `WARNING` 50%, `NEAR_LIMIT` 75%, `CRITICAL` 90%, `EXCEEDED` 100%).
- **Recurring Transactions**: Automatic interval & amount-similarity detection (Weekly, Monthly, Quarterly, Yearly) plus manual subscription management.
- **Analytics & Insights**: Interactive Recharts visualizations (Income vs Expenses, Expense Donut, Spending Trends, Monthly Savings) and calculated rule-based financial insights.
- **Dark/Light Mode & Responsive UI**: Accessible desktop sidebar, mobile navigation drawer, and theme switcher.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide React, React Hook Form, Zod
- **Backend**: Next.js Route Handlers, Auth.js v5, Plaid Node SDK
- **Database**: PostgreSQL, Prisma ORM
- **Testing**: Vitest (unit & integration), Playwright (E2E)

---

## Local Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   Generate secrets:
   ```bash
   openssl rand -base64 32   # AUTH_SECRET
   openssl rand -hex 32      # ENCRYPTION_KEY
   ```

3. **Start PostgreSQL (via Docker Compose)**
   ```bash
   docker compose up -d
   ```
   *(Or point `DATABASE_URL` in `.env` to a Neon or Supabase PostgreSQL instance.)*

4. **Run Prisma migrations and seed Demo Data**
   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```
   This seeds default categories and a demo user:
   - **Email**: `demo@ledgerflow.app`
   - **Password**: `DemoPass123!`

5. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Plaid Sandbox Setup

1. Sign up at [dashboard.plaid.com](https://dashboard.plaid.com/developers/keys).
2. Copy your `client_id` and `sandbox` secret into `.env`:
   ```env
   PLAID_CLIENT_ID="your-client-id"
   PLAID_SECRET="your-sandbox-secret"
   PLAID_ENV="sandbox"
   PLAID_PRODUCTS="transactions"
   PLAID_COUNTRY_CODES="US"
   ```
3. In the app, navigate to **Accounts → Connect Account (Plaid)** and use Plaid Sandbox test credentials (`user_good` / `pass_good`).

---

## Verification & Testing

```bash
npm test          # Vitest unit & integration tests
npm run typecheck # TypeScript compiler check
npm run lint      # ESLint check
npm run build     # Production build
npm run test:e2e  # Playwright E2E tests (requires running app)
```

---

## Deployment (Vercel + Neon / Supabase)

1. Provision a PostgreSQL database on **Neon** or **Supabase** and copy the pooled connection string.
2. Push your code to GitHub and import the repository into **Vercel**.
3. Configure all variables from `.env.example` in Vercel Project Settings (`DATABASE_URL`, `AUTH_SECRET`, `AUTH_URL`, `ENCRYPTION_KEY`, `PLAID_*`, `NEXT_PUBLIC_APP_URL`).
4. Run `npx prisma migrate deploy` against your production database and deploy.

---

## Documentation

- [PROJECT_PLAN.md](./PROJECT_PLAN.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)
- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md)
- [TASKS.md](./TASKS.md)
