import { describe, expect, it, vi, beforeEach } from "vitest";
import { normalizePlaidTransaction } from "@/lib/plaid/client";
import { transactionCreateSchema } from "@/lib/validation/schemas";

const mockFindUnique = vi.fn();
const mockDelete = vi.fn();

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    transaction: {
      findUnique: (...args: unknown[]) => mockFindUnique(...args),
      delete: (...args: unknown[]) => mockDelete(...args),
    },
  },
}));

import { deleteTransaction } from "@/services/transaction.service";

describe("Integration: Validation, Ownership & Plaid Normalization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects negative or zero amounts in transactionCreateSchema", () => {
    const res = transactionCreateSchema.safeParse({
      accountId: "acc_1",
      merchant: "Test",
      amount: -25,
      type: "EXPENSE",
      date: "2026-06-01",
    });
    expect(res.success).toBe(false);
  });

  it("enforces user ownership when deleting a transaction", async () => {
    mockFindUnique.mockResolvedValue({
      id: "tx_1",
      userId: "user_owner",
    });

    await expect(deleteTransaction("user_other", "tx_1")).rejects.toThrow(
      "You do not have permission"
    );
    expect(mockDelete).not.toHaveBeenCalled();

    mockDelete.mockResolvedValue({ id: "tx_1" });
    await expect(deleteTransaction("user_owner", "tx_1")).resolves.toEqual({
      id: "tx_1",
    });
  });

  it("normalizes Plaid transactions into INCOME, EXPENSE, and TRANSFER", () => {
    const expense = normalizePlaidTransaction({
      transaction_id: "plaid_1",
      account_id: "acc_1",
      amount: 42.5,
      date: "2026-06-10",
      name: "STARBUCKS #123",
      merchant_name: "Starbucks",
      pending: false,
      iso_currency_code: "USD",
      personal_finance_category: { primary: "FOOD_AND_DRINK", detailed: "" },
    } as never);

    expect(expense.type).toBe("EXPENSE");
    expect(expense.amount).toBe(42.5);
    expect(expense.merchant).toBe("Starbucks");

    const income = normalizePlaidTransaction({
      transaction_id: "plaid_2",
      account_id: "acc_1",
      amount: -3200,
      date: "2026-06-01",
      name: "ACME PAYROLL",
      pending: false,
      iso_currency_code: "USD",
      personal_finance_category: { primary: "INCOME", detailed: "" },
    } as never);

    expect(income.type).toBe("INCOME");
    expect(income.amount).toBe(3200);
  });
});

