# API DOCUMENTATION — Personal Finance Dashboard

All API routes return a standardized JSON envelope:

**Success**
```json
{
  "success": true,
  "data": {},
  "message": "Operation completed successfully"
}
```

**Error**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error description"
  }
}
```

---

## 1. Authentication
- `POST /api/auth/register` — Register a new user (`name`, `email`, `password`). Hashes password with bcryptjs (12 rounds), creates `UserPreferences`, and optionally seeds demo data if requested.
- `POST /api/auth/[...nextauth]` — Auth.js v5 Credentials & Google OAuth handler.
- `POST /api/auth/forgot-password` — Validates email and initiates password reset token flow (rate-limited).

## 2. Dashboard & Analytics
- `GET /api/dashboard?range=this_month|last_month|last_3_months|this_year|custom&from=&to=`
  - Returns KPI cards (Total Balance, Total Income, Total Expenses, Savings, Savings Rate + period-over-period deltas), Income vs Expenses monthly series, Expense Breakdown by category, Spending Trends, and recent transactions.
- `GET /api/analytics?range=...&granularity=daily|weekly|monthly`
  - Returns detailed analytics: average daily spending, highest spending category, largest transaction, MoM comparison, category comparison, account comparison, and rule-based Financial Insights.

## 3. Transactions
- `GET /api/transactions?search=&categoryId=&accountId=&type=&from=&to=&sortBy=date|amount&sortOrder=asc|desc&page=1&limit=20`
  - Paginated, filtered, and sorted list of user transactions.
- `POST /api/transactions` — Create manual transaction (auto-categorizes if category omitted).
- `GET /api/transactions/[id]` — Fetch single transaction owned by user.
- `PATCH /api/transactions/[id]` — Update transaction fields; if `categoryId` changes, saves a `MerchantCategoryRule` for future auto-categorization.
- `DELETE /api/transactions/[id]` — Delete transaction owned by user.
- `GET /api/transactions/export?...` — Streams RFC-4180 CSV file matching active filters.

## 4. Categories
- `GET /api/categories` — Lists system default categories + user's custom categories.
- `POST /api/categories` — Creates a custom category for the user.

## 5. Accounts & Plaid
- `GET /api/accounts` — Lists connected & demo accounts with institution metadata and sync status.
- `POST /api/accounts` — Create a manual account.
- `DELETE /api/accounts/[id]` — Disconnect/delete an account owned by user (calls Plaid `/item/remove` if Plaid-linked).
- `POST /api/accounts/sync` — Triggers Plaid `/transactions/sync` for one or all Plaid-linked accounts, normalizing & upserting transactions without duplicates.
- `POST /api/plaid/create-link-token` — Creates a server-side Plaid Link token.
- `POST /api/plaid/exchange-public-token` — Exchanges `public_token` for `access_token`, encrypts with AES-256-GCM, stores `ConnectedAccount`(s), and performs initial sync.
- `POST /api/plaid/webhook` — Verifies Plaid webhook signature (JWT/JWK verification when configured) and processes `SYNC_UPDATES_AVAILABLE` / `ITEM_ERROR`.

## 6. Budgets
- `GET /api/budgets?month=&year=` — Lists budgets with calculated `spent`, `remaining`, `percentage`, and `alertState` (`SAFE`, `WARNING`, `NEAR_LIMIT`, `EXCEEDED`).
- `POST /api/budgets` — Create monthly budget.
- `PATCH /api/budgets/[id]` — Update monthly limit or name.
- `DELETE /api/budgets/[id]` — Delete budget.

## 7. Recurring Transactions
- `GET /api/recurring` — Lists active and inactive recurring transactions/subscriptions.
- `POST /api/recurring` — Manually add a recurring transaction.
- `POST /api/recurring/detect` — Runs the recurring detection engine across user's transaction history and upserts detected patterns.
- `PATCH /api/recurring/[id]` — Toggle `isActive`, update frequency/amount/nextExpectedDate.
- `DELETE /api/recurring/[id]` — Delete recurring item.

## 8. Settings & Demo Mode
- `GET /api/settings` — Returns user profile & `UserPreferences`.
- `PATCH /api/settings` — Updates name, currency, theme, timezone.
- `POST /api/demo/toggle` — Enables or disables Demo Mode for the user (seeds isolated demo data on first enable; removes demo records when disabled or cleared).

