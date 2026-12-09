import { Plaid, PlaidClient, PlaidEnvironment } from "plaid";
import type { TransactionType } from "@prisma/client";

export function isPlaidConfigured(): boolean {
  return Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
}

let cachedPlaidClient: PlaidClient | null = null;

export function getPlaidClient(): PlaidClient {
  if (cachedPlaidClient) return cachedPlaidClient;

  const envName = (process.env.PLAID_ENV || "sandbox").toLowerCase();
  const environment =
    envName === "production"
      ? PlaidEnvironment.Production
      : PlaidEnvironment.Sandbox;

  cachedPlaidClient = new PlaidClient({
    environment,
    clientId: process.env.PLAID_CLIENT_ID || "",
    secret: process.env.PLAID_SECRET || "",
  });
  return cachedPlaidClient;
}

export function getPlaidProducts(): Plaid.Products[] {
  const raw = process.env.PLAID_PRODUCTS || "transactions";
  return raw
    .split(",")
    .map((p) => p.trim() as Plaid.Products)
    .filter(Boolean);
}

export function getPlaidCountryCodes(): Plaid.CountryCode[] {
  const raw = process.env.PLAID_COUNTRY_CODES || "US";
  return raw
    .split(",")
    .map((c) => c.trim() as Plaid.CountryCode)
    .filter(Boolean);
}

export function normalizePlaidTransaction(tx: Plaid.Transaction): {
  plaidTransactionId: string;
  merchant: string;
  description: string;
  amount: number;
  type: TransactionType;
  date: Date;
  pending: boolean;
  currency: string;
  plaidCategories: string[];
} {
  // In Plaid: positive amount = money leaving account (EXPENSE), negative = money entering (INCOME)
  const isIncome = tx.amount < 0;
  const primaryCategory = tx.personal_finance_category?.primary;
  const isTransfer =
    primaryCategory === "TRANSFER_IN" || primaryCategory === "TRANSFER_OUT";

  const type: TransactionType = isTransfer
    ? "TRANSFER"
    : isIncome
      ? "INCOME"
      : "EXPENSE";

  return {
    plaidTransactionId: tx.transaction_id,
    merchant: tx.merchant_name || tx.name || "Unknown Merchant",
    description: tx.name || tx.merchant_name || "Bank Transaction",
    amount: Math.abs(tx.amount),
    type,
    date: new Date(tx.date),
    pending: tx.pending,
    currency: tx.iso_currency_code || "USD",
    plaidCategories: [
      ...(primaryCategory ? [primaryCategory] : []),
      ...(tx.category ?? []),
    ],
  };
}
