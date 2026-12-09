# TASKS — Personal Finance Dashboard

## Phase 1: Planning & Architecture
- [x] Inspect workspace and environment tools
- [x] Create `PROJECT_PLAN.md`
- [x] Create `ARCHITECTURE.md`
- [x] Create `DATABASE_SCHEMA.md`
- [x] Create `API_DOCUMENTATION.md`
- [x] Create `TASKS.md`

## Phase 2: Project Setup
- [x] Initialize Next.js (TypeScript, Tailwind CSS, App Router, ESLint, `src/`)
- [x] Install core dependencies (`prisma`, `@prisma/client`, `next-auth`, `bcryptjs`, `zod`, `react-hook-form`, `@hookform/resolvers`, `recharts`, `lucide-react`, `plaid`, `react-plaid-link`, `date-fns`, `clsx`, `tailwind-merge`)
- [x] Install dev/test dependencies (`vitest`, `@vitejs/plugin-react`, `@playwright/test`, `tsx`)
- [x] Configure shadcn/ui-inspired primitives & theme variables
- [x] Create `.env.example` and `docker-compose.yml` for local PostgreSQL
- [x] Verify build and production server startup

## Phase 3: UI/UX & Design System
- [x] Configure typography, fintech color tokens, dark/light mode (`ThemeProvider`, `ThemeToggle`)
- [x] Build reusable UI primitives (`Button`, `Card`, `Input`, `Select`, `Modal`, `Badge`, `Skeleton`, `ConfirmationDialog`)
- [x] Build layout components (`DashboardShell`, `PageHeader`, mobile drawer)
- [x] Build shared components (`StatCard`, `CurrencyDisplay`, `PercentageChange`, `DateRangePicker`, `SearchBar`, `EmptyState`, `LoadingSkeleton`, `ErrorState`)
- [x] Build public pages (`/`, `/login`, `/register`, `/forgot-password`)

## Phase 4: Database & Seeding
- [x] Write `prisma/schema.prisma` with all models, relations, indexes, and unique constraints
- [x] Validate schema and generate Prisma Client (`npx prisma validate && npx prisma generate`)
- [x] Write `prisma/seed.ts` & `src/lib/db/seed-data.ts` (default categories + rich 6-month Demo Mode dataset + demo user)
- [x] Start PostgreSQL (Neon PostgreSQL), run `npx prisma migrate dev --name init`, and verify `npm run db:seed` idempotently

## Phase 5: Authentication & Security Foundation
- [x] Implement AES-256-GCM encryption (`src/lib/security/encryption.ts`)
- [x] Implement rate limiter & centralized error handling (`src/lib/security/errors.ts`, `rate-limit.ts`)
- [x] Configure Auth.js v5 (`src/lib/auth/auth.ts`) with Credentials + optional Google OAuth
- [x] Implement `src/proxy.ts` protecting `/dashboard/*`
- [x] Implement `/api/auth/register`, `/api/auth/forgot-password`, `/api/settings`, `/api/demo/toggle`

## Phase 6: Transactions & Categorization
- [x] Build categorization engine (`src/lib/categorization/engine.ts`)
- [x] Build `transaction.service.ts` (CRUD, search, filter, sort, pagination, CSV export)
- [x] Build `/api/transactions`, `/api/transactions/[id]`, `/api/transactions/export`, `/api/categories`
- [x] Build `/dashboard/transactions` page

## Phase 7: Accounts & Plaid Integration
- [x] Build Plaid v52 client & normalizer (`src/lib/plaid/client.ts`)
- [x] Build `plaid.service.ts`
- [x] Build `/api/accounts`, `/api/accounts/[id]`, `/api/accounts/sync`
- [x] Build `/api/plaid/create-link-token`, `/api/plaid/exchange-public-token`, `/api/plaid/webhook`
- [x] Build `/dashboard/accounts` page

## Phase 8: Dashboard & Analytics
- [x] Build `analytics.service.ts` using PostgreSQL aggregations
- [x] Build Recharts components (`IncomeExpenseChart`, `ExpenseDonutChart`, `SpendingTrendChart`, `SavingsChart`)
- [x] Build `/api/dashboard` & `/api/analytics`
- [x] Wire `/dashboard` home page and `/dashboard/analytics` page

## Phase 9: Budgets
- [x] Build `budget.service.ts` with 50/75/90/100% alert calculation
- [x] Build `/api/budgets` & `/api/budgets/[id]`
- [x] Build `/dashboard/budgets` page

## Phase 10: Recurring Transactions
- [x] Build `recurring.service.ts` (pattern detection + CRUD)
- [x] Build `/api/recurring`, `/api/recurring/[id]`, `/api/recurring/detect`
- [x] Build `/dashboard/recurring` page

## Phase 11: Financial Insights & Settings
- [x] Implement calculated rule-based financial insights in `analytics.service.ts`
- [x] Wire Insights into `/dashboard` and `/dashboard/analytics`
- [x] Build `/dashboard/settings` page (profile, currency, theme, Demo Mode toggle, integrations)

## Phase 12: Testing
- [x] Unit tests (analytics calculations, categorization, recurring detection, date ranges, encryption)
- [x] Integration tests (Zod validation, ownership checks, Plaid normalization)
- [x] E2E test suite authored in Playwright (`tests/e2e/finance.spec.ts`)
- [x] Execute Playwright E2E suite against live PostgreSQL + seeded Demo Mode (`npm run test:e2e`)

## Phase 13 & 14: Security Review & Production Readiness
- [x] Security headers in `next.config.ts`
- [x] Run `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build`
- [x] Write comprehensive `README.md` with setup, Plaid sandbox, and deployment instructions
