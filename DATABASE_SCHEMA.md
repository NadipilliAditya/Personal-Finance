# DATABASE SCHEMA — Personal Finance Dashboard

## 1. Entity Relationship Overview

- **User** `1 ── *` **ConnectedAccount**
- **User** `1 ── *` **Transaction**
- **User** `1 ── *` **Category** (plus system default categories where `userId IS NULL`)
- **User** `1 ── *` **Budget**
- **User** `1 ── *` **RecurringTransaction**
- **User** `1 ── *` **MerchantCategoryRule** (stores user category overrides by normalized merchant)
- **User** `1 ── *` **Notification**
- **User** `1 ── 1` **UserPreferences**
- **FinancialInstitution** `1 ── *` **ConnectedAccount**
- **ConnectedAccount** `1 ── *` **Transaction**
- **ConnectedAccount** `0..1 ── *` **Budget** (optional account scope)
- **Category** `1 ── *` **Transaction**, **Budget**, **RecurringTransaction**

---

## 2. Models & Constraints

### `User`
- `id`: String (CUID, PK)
- `name`: String
- `email`: String (Unique)
- `passwordHash`: String? (nullable for OAuth users)
- `emailVerified`: DateTime?
- `image`: String?
- `createdAt`, `updatedAt`: DateTime

### `UserPreferences`
- `id`: String (CUID, PK)
- `userId`: String (Unique FK → `User.id`, `onDelete: Cascade`)
- `currency`: String (default `"USD"`)
- `theme`: String (default `"system"`)
- `timezone`: String (default `"UTC"`)
- `demoMode`: Boolean (default `false`)
- `createdAt`, `updatedAt`: DateTime

### `FinancialInstitution`
- `id`: String (CUID, PK)
- `institutionId`: String (Unique, Plaid `institution_id` or `"demo_bank"`)
- `name`: String
- `logo`: String?
- `createdAt`: DateTime

### `ConnectedAccount`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `institutionId`: String? (FK → `FinancialInstitution.id`)
- `plaidItemId`: String?
- `encryptedAccessToken`: String? (AES-256-GCM encrypted)
- `plaidCursor`: String? (for `/transactions/sync`)
- `accountId`: String? (Plaid `account_id`)
- `name`: String
- `officialName`: String?
- `mask`: String? (last 4 digits)
- `type`: String (`depository`, `credit`, `investment`, `loan`, `manual`)
- `subtype`: String? (`checking`, `savings`, `credit card`)
- `currency`: String (default `"USD"`)
- `balance`: Decimal(14, 2)
- `availableBalance`: Decimal(14, 2)?
- `isActive`: Boolean (default `true`)
- `isDemo`: Boolean (default `false`)
- `lastSyncedAt`: DateTime?
- `syncStatus`: Enum `SyncStatus` (`IDLE`, `SYNCING`, `SUCCESS`, `ERROR`, `REAUTH_REQUIRED`)
- `syncError`: String?
- `createdAt`, `updatedAt`: DateTime
- **Unique**: `@@unique([userId, accountId])`
- **Index**: `@@index([userId, isActive])`, `@@index([plaidItemId])`

### `Category`
- `id`: String (CUID, PK)
- `userId`: String? (FK → `User.id`, `onDelete: Cascade`; `NULL` = system default)
- `name`: String
- `icon`: String
- `color`: String
- `type`: Enum `TransactionType` (`INCOME`, `EXPENSE`, `TRANSFER`)
- `isDefault`: Boolean (default `false`)
- `createdAt`: DateTime
- **Unique**: `@@unique([userId, name, type])`

### `Transaction`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `accountId`: String (FK → `ConnectedAccount.id`, `onDelete: Cascade`)
- `plaidTransactionId`: String? (Unique per user via `@@unique([userId, plaidTransactionId])`)
- `merchant`: String
- `description`: String
- `amount`: Decimal(14, 2) (positive magnitude; direction determined by `type`)
- `currency`: String (default `"USD"`)
- `date`: DateTime
- `postedDate`: DateTime?
- `categoryId`: String? (FK → `Category.id`, `onDelete: SetNull`)
- `subcategory`: String?
- `type`: Enum `TransactionType` (`INCOME`, `EXPENSE`, `TRANSFER`)
- `paymentMethod`: String?
- `pending`: Boolean (default `false`)
- `notes`: String?
- `source`: Enum `TransactionSource` (`PLAID`, `MANUAL`, `DEMO`)
- `isRecurring`: Boolean (default `false`)
- `isDemo`: Boolean (default `false`)
- `createdAt`, `updatedAt`: DateTime
- **Indexes**:
  - `@@index([userId, date(sort: Desc)])`
  - `@@index([userId, categoryId])`
  - `@@index([userId, accountId])`
  - `@@index([userId, type, date])`
  - `@@unique([userId, plaidTransactionId])`

### `MerchantCategoryRule`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `normalizedMerchant`: String
- `categoryId`: String (FK → `Category.id`, `onDelete: Cascade`)
- `createdAt`, `updatedAt`: DateTime
- **Unique**: `@@unique([userId, normalizedMerchant])`

### `Budget`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `name`: String
- `categoryId`: String (FK → `Category.id`, `onDelete: Cascade`)
- `accountId`: String? (FK → `ConnectedAccount.id`, `onDelete: SetNull`)
- `amount`: Decimal(14, 2)
- `month`: Int (1–12)
- `year`: Int
- `isDemo`: Boolean (default `false`)
- `createdAt`, `updatedAt`: DateTime
- **Unique**: `@@unique([userId, categoryId, month, year, accountId])`
- **Index**: `@@index([userId, year, month])`

### `RecurringTransaction`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `accountId`: String? (FK → `ConnectedAccount.id`, `onDelete: SetNull`)
- `categoryId`: String? (FK → `Category.id`, `onDelete: SetNull`)
- `merchant`: String
- `amount`: Decimal(14, 2)
- `frequency`: Enum `RecurringFrequency` (`WEEKLY`, `MONTHLY`, `QUARTERLY`, `YEARLY`)
- `nextExpectedDate`: DateTime
- `lastPaidDate`: DateTime?
- `isActive`: Boolean (default `true`)
- `isManual`: Boolean (default `false`)
- `isDemo`: Boolean (default `false`)
- `createdAt`, `updatedAt`: DateTime
- **Index**: `@@index([userId, isActive, nextExpectedDate])`

### `Notification`
- `id`: String (CUID, PK)
- `userId`: String (FK → `User.id`, `onDelete: Cascade`)
- `title`: String
- `message`: String
- `type`: Enum `NotificationType` (`INFO`, `WARNING`, `ALERT`, `SUCCESS`)
- `read`: Boolean (default `false`)
- `createdAt`: DateTime
- **Index**: `@@index([userId, read, createdAt(sort: Desc)])`

