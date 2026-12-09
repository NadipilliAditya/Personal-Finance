# PROJECT PLAN — Personal Finance Dashboard

## 1. Executive Summary
The **Personal Finance Dashboard** (branded as **LedgerFlow** in UI copy) is a production-grade, full-stack financial management SaaS application built with Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, Prisma ORM, PostgreSQL, Auth.js, Recharts, and Plaid API.

Users can connect bank accounts via Plaid Link (or explore immediately in **Demo Mode** without bank credentials), import and normalize transactions, manually add/edit transactions, automatically categorize expenses, set monthly budgets with threshold alerts, detect recurring subscriptions/bills, analyze cash flow and spending trends, and export data to CSV.

---

## 2. Core Objectives & Scope
1. **Authentication & Isolation**: Email/password registration and login (bcrypt/Argon2 hashing, Auth.js JWT/session management), optional Google OAuth, password recovery flow, and strict user-level data isolation across all queries and API routes.
2. **Plaid Sandbox Integration**: Server-side Plaid client, Link token creation, public token exchange, AES-256-GCM encrypted access token storage, account & transaction sync with cursor/duplicate protection (`plaidTransactionId` unique constraint), and webhook verification.
3. **Demo Mode**: Toggleable, isolated sample experience seeding 3 realistic bank accounts, 120+ transactions spanning 6 months, 12 expense/income categories, recurring subscriptions, and monthly budgets without touching real user data.
4. **Transaction Management**: Full CRUD, search, multi-filter (category, account, date range, type), sorting, pagination, inline/modal category overrides, notes, and RFC-4180 CSV export.
5. **Categorization Engine**: Priority pipeline (User custom rule → Previously saved merchant mapping → Rule-based keyword matcher → Plaid category → Uncategorized) with an extensible interface for future AI categorization.
6. **Budgets & Alerts**: Monthly category budgets (with optional account scope), real-time spent/remaining calculations, and visual alert states (Safe <50%, Warning 50–74%, Near Limit 75–89%, Exceeded ≥90%/100%).
7. **Recurring Detection**: Interval & amount-similarity detector (Weekly, Monthly, Quarterly, Yearly) plus manual recurring tagging and next-expected-date projection.
8. **Analytics & Insights**: PostgreSQL-backed aggregations for KPIs (Total Balance, Total Income, Total Expenses, Savings, Savings Rate), Recharts visualizations (Income vs Expenses, Expense Donut, Spending Trends, Monthly Savings, Budget Progress), and deterministic rule-based financial insights.
9. **Testing & Production Readiness**: Vitest unit & integration tests, Playwright E2E tests, security hardening, Docker Compose for local PostgreSQL, `.env.example`, and Vercel/Neon/Supabase deployment guide.

---

## 3. Development Roadmap

| Phase | Milestone | Key Deliverables |
|---|---|---|
| **1** | Planning & Architecture | `PROJECT_PLAN.md`, `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_DOCUMENTATION.md`, `TASKS.md` |
| **2** | Project Setup | Next.js App Router, TypeScript, Tailwind CSS v4, shadcn/ui, ESLint, Prisma, `.env.example`, `docker-compose.yml` |
| **3** | UI/UX & Design System | Landing page, auth pages, responsive sidebar/header, theme toggle, reusable fintech components |
| **4** | Database & Seeding | Prisma schema, migrations, default categories, realistic 6-month Demo Mode seed |
| **5** | Authentication | Auth.js v5 (Credentials + optional Google), route middleware, registration, password reset, profile/preferences |
| **6** | Transactions & Categorization | CRUD APIs, search/filter/sort/pagination, rule-based + learned merchant categorization, CSV export |
| **7** | Accounts & Plaid | Plaid Link flow, encrypted token storage, account sync, duplicate prevention, webhook handler |
| **8** | Dashboard & Analytics | KPI cards, date range picker, Recharts visualizations, PostgreSQL aggregations |
| **9** | Budgets | Monthly budget CRUD, spending progress bars, 50/75/90/100% alert states |
| **10** | Recurring Transactions | Detection engine, manual mark/unmark, subscription & bill tracker |
| **11** | Financial Insights | Rule-based comparative insights (MoM deltas, budget utilization, subscription totals) |
| **12** | Testing | Unit tests (Vitest), API integration tests, Playwright E2E suite |
| **13** | Security Review | Zod validation audit, ownership checks, rate limiting, security headers, secret audit |
| **14** | Production Readiness | `next build` verification, accessibility & responsive check, `README.md` & deployment docs |

