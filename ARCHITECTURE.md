# ARCHITECTURE — Personal Finance Dashboard

## 1. High-Level System Architecture

```
User Browser (Next.js App Router Client + Server Components)
       │
       ├── Public Routes: /, /login, /register, /forgot-password
       └── Protected Routes: /dashboard, /transactions, /accounts,
                             /budgets, /analytics, /recurring, /settings
       │
       ▼
Next.js Middleware (Auth.js Session Guard + Security Headers)
       │
       ▼
REST API Route Handlers (/api/*) & Server Actions
  ├── Zod Input Validation
  ├── Rate Limiting (in-memory sliding window / Upstash-ready)
  └── Ownership & Auth Context Enforcement
       │
       ▼
Application Service Layer (src/services/*)
  ├── transaction.service.ts
  ├── account.service.ts
  ├── budget.service.ts
  ├── analytics.service.ts
  ├── recurring.service.ts
  ├── insights.service.ts
  ├── categorization.service.ts
  └── plaid.service.ts
       │
       ├──────────────────────────┬──────────────────────────┐
       ▼                          ▼                          ▼
PostgreSQL (Prisma ORM)     Plaid API (Server SDK)     AES-256-GCM Crypto
- Normalized models         - Link Token               - Encrypt/Decrypt
- Aggregations              - Token Exchange             Plaid access tokens
- Unique constraints        - Accounts & Tx Sync
```

---

## 2. Architectural Principles
1. **Strict Layer Separation**:
   - `src/app/` handles routing, layouts, and HTTP request/response marshaling.
   - `src/services/` encapsulates all business logic, ownership checks, and orchestration.
   - `src/lib/` provides pure utilities: Prisma client (`db`), Auth.js config (`auth`), Plaid client (`plaid`), AES-256-GCM encryption (`security`), Zod schemas (`validation`), categorization engine (`categorization`), and analytics helpers (`analytics`).
2. **Zero Client-Side Secrets**:
   - Plaid `client_id`, `secret`, `access_token`, and `ENCRYPTION_KEY` never leave the server.
   - Plaid access tokens are encrypted at rest using AES-256-GCM (`iv:authTag:ciphertext`) before writing to `ConnectedAccount.encryptedAccessToken`.
3. **User-Level Data Isolation**:
   - Every database query in `src/services/*` scopes by `userId` from the verified server session (`auth()`).
   - Single-resource reads/updates/deletes verify `record.userId === session.user.id` before mutating.
4. **Demo Mode Isolation**:
   - Users can toggle Demo Mode in Settings or sign in with the one-click Demo Account (`demo@ledgerflow.app`).
   - Demo accounts and transactions are tagged (`isDemo: true` or scoped to the demo user / demo workspace flag) so real Plaid-connected data is never polluted.
5. **Centralized Error Handling**:
   - Custom `AppError` hierarchy (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `ExternalServiceError`) mapped by `apiHandler()` to consistent JSON responses:
     - Success: `{ success: true, data, message }`
     - Error: `{ success: false, error: { code, message } }`
   - Stack traces are logged server-side (redacting tokens/passwords) and never returned to clients.

---

## 3. Directory Structure

```
src/
├── app/
│   ├── (auth)/
│   │   ├── login/page.tsx
│   │   ├── register/page.tsx
│   │   └── forgot-password/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── transactions/page.tsx
│   │   ├── accounts/page.tsx
│   │   ├── budgets/page.tsx
│   │   ├── analytics/page.tsx
│   │   ├── recurring/page.tsx
│   │   └── settings/page.tsx
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts
│   │   ├── auth/register/route.ts
│   │   ├── auth/forgot-password/route.ts
│   │   ├── dashboard/route.ts
│   │   ├── transactions/route.ts
│   │   ├── transactions/[id]/route.ts
│   │   ├── transactions/export/route.ts
│   │   ├── categories/route.ts
│   │   ├── accounts/route.ts
│   │   ├── accounts/[id]/route.ts
│   │   ├── accounts/sync/route.ts
│   │   ├── budgets/route.ts
│   │   ├── budgets/[id]/route.ts
│   │   ├── analytics/route.ts
│   │   ├── recurring/route.ts
│   │   ├── recurring/[id]/route.ts
│   │   ├── recurring/detect/route.ts
│   │   ├── settings/route.ts
│   │   ├── demo/toggle/route.ts
│   │   └── plaid/
│   │       ├── create-link-token/route.ts
│   │       ├── exchange-public-token/route.ts
│   │       └── webhook/route.ts
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── ui/               # shadcn/ui primitives
│   ├── layout/           # Sidebar, Header, PageHeader, ThemeToggle, MobileNav
│   ├── dashboard/        # StatCard, CurrencyDisplay, PercentageChange, InsightsCard
│   ├── charts/           # IncomeExpenseChart, ExpenseDonutChart, SpendingTrendChart, SavingsChart
│   ├── transactions/     # TransactionTable, TransactionCard, TransactionFilters, TransactionModal
│   ├── accounts/         # AccountCard, PlaidLinkButton
│   ├── budgets/          # BudgetCard, BudgetProgress, BudgetModal
│   ├── recurring/        # RecurringList, RecurringModal
│   └── shared/           # EmptyState, LoadingSkeleton, ErrorState, ConfirmationDialog, DateRangePicker, SearchBar
├── lib/
│   ├── auth/             # Auth.js config & helpers
│   ├── db/               # Prisma singleton
│   ├── plaid/            # Plaid client & normalizers
│   ├── categorization/   # Rule-based + merchant memory engine
│   ├── analytics/        # Calculation & insight helpers
│   ├── security/         # AES-256-GCM encryption, rate limiter, API error handler
│   ├── validation/       # Zod schemas
│   └── utils/            # Currency, date range, CSV formatting
├── services/             # Business logic layer
├── hooks/                # Custom React hooks
├── types/                # Shared TypeScript interfaces
└── middleware.ts         # Route protection
```

