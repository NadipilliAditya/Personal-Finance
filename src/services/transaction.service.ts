import { prisma } from "@/lib/db/prisma";
import {
  defaultCategorizationProvider,
  normalizeMerchantName,
} from "@/lib/categorization/engine";
import { ForbiddenError, NotFoundError } from "@/lib/security/errors";
import { toCsv } from "@/lib/utils/format";
import type { Prisma, TransactionType } from "@prisma/client";

export interface TransactionFiltersInput {
  search?: string;
  categoryId?: string;
  accountId?: string;
  type?: TransactionType;
  from?: string;
  to?: string;
  sortBy?: "date" | "amount";
  sortOrder?: "asc" | "desc";
  page?: number;
  limit?: number;
}

export async function resolveCategoryIdForTransaction(
  userId: string,
  merchant: string,
  description: string,
  type: TransactionType,
  explicitCategoryId?: string | null,
  plaidCategories?: string[]
): Promise<string | null> {
  // 1. User's explicit choice
  if (explicitCategoryId) {
    return explicitCategoryId;
  }

  // 2. Previously saved merchant category rule
  const normalized = normalizeMerchantName(merchant);
  if (normalized) {
    const learnedRule = await prisma.merchantCategoryRule.findUnique({
      where: {
        userId_normalizedMerchant: {
          userId,
          normalizedMerchant: normalized,
        },
      },
    });
    if (learnedRule) {
      return learnedRule.categoryId;
    }
  }

  // 3 & 4. Rule-based categorization -> Plaid category fallback
  const suggestedName = await defaultCategorizationProvider.categorize({
    merchant,
    description,
    amount: 0,
    type,
    plaidCategories,
  });

  if (suggestedName) {
    const matchedCategory = await prisma.category.findFirst({
      where: {
        name: suggestedName,
        OR: [{ userId }, { userId: null }],
      },
      orderBy: { userId: "desc" },
    });
    if (matchedCategory) {
      return matchedCategory.id;
    }
  }

  // 5. Fallback to "Other" or null
  const fallback = await prisma.category.findFirst({
    where: {
      name: type === "INCOME" ? "Salary & Income" : type === "TRANSFER" ? "Transfer" : "Other",
      userId: null,
    },
  });
  return fallback?.id ?? null;
}

function buildWhereClause(
  userId: string,
  filters: TransactionFiltersInput
): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = { userId };

  if (filters.search) {
    const q = filters.search.trim();
    where.OR = [
      { merchant: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
    ];
  }

  if (filters.categoryId) {
    where.categoryId = filters.categoryId;
  }
  if (filters.accountId) {
    where.accountId = filters.accountId;
  }
  if (filters.type) {
    where.type = filters.type;
  }
  if (filters.from || filters.to) {
    where.date = {};
    if (filters.from) {
      where.date.gte = new Date(filters.from);
    }
    if (filters.to) {
      const toDate = new Date(filters.to);
      toDate.setHours(23, 59, 59, 999);
      where.date.lte = toDate;
    }
  }

  return where;
}

export async function listTransactions(
  userId: string,
  filters: TransactionFiltersInput
) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
  const skip = (page - 1) * limit;

  const where = buildWhereClause(userId, filters);
  const orderByField = filters.sortBy === "amount" ? "amount" : "date";
  const orderByDir = filters.sortOrder === "asc" ? "asc" : "desc";

  const [items, total] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: {
        category: { select: { id: true, name: true, color: true, icon: true } },
        account: { select: { id: true, name: true, mask: true, isDemo: true } },
      },
      orderBy: [{ [orderByField]: orderByDir }, { createdAt: "desc" }],
      skip,
      take: limit,
    }),
    prisma.transaction.count({ where }),
  ]);

  return {
    items: items.map((t) => ({
      ...t,
      amount: Number(t.amount),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function createTransaction(
  userId: string,
  input: {
    accountId: string;
    merchant: string;
    description?: string;
    amount: number;
    type: TransactionType;
    categoryId?: string | null;
    date: string;
    notes?: string | null;
    pending?: boolean;
    isRecurring?: boolean;
  }
) {
  const account = await prisma.connectedAccount.findUnique({
    where: { id: input.accountId },
  });
  if (!account || account.userId !== userId) {
    throw new ForbiddenError("Invalid account selected");
  }

  const description = input.description?.trim() || input.merchant;
  const resolvedCategoryId = await resolveCategoryIdForTransaction(
    userId,
    input.merchant,
    description,
    input.type,
    input.categoryId
  );

  const tx = await prisma.transaction.create({
    data: {
      userId,
      accountId: input.accountId,
      merchant: input.merchant,
      description,
      amount: input.amount,
      currency: account.currency,
      date: new Date(input.date),
      categoryId: resolvedCategoryId,
      type: input.type,
      notes: input.notes ?? null,
      pending: input.pending ?? false,
      isRecurring: input.isRecurring ?? false,
      source: account.isDemo ? "DEMO" : "MANUAL",
      isDemo: account.isDemo,
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
      account: { select: { id: true, name: true, mask: true, isDemo: true } },
    },
  });

  // Update manual account balance when adding a manual transaction
  if (!account.plaidItemId) {
    const delta =
      input.type === "INCOME"
        ? input.amount
        : input.type === "EXPENSE"
          ? -input.amount
          : 0;
    if (delta !== 0) {
      await prisma.connectedAccount.update({
        where: { id: account.id },
        data: { balance: { increment: delta } },
      });
    }
  }

  return { ...tx, amount: Number(tx.amount) };
}

export async function updateTransaction(
  userId: string,
  txId: string,
  input: {
    merchant?: string;
    description?: string;
    amount?: number;
    type?: TransactionType;
    categoryId?: string | null;
    accountId?: string;
    date?: string;
    notes?: string | null;
    pending?: boolean;
    isRecurring?: boolean;
  }
) {
  const existing = await prisma.transaction.findUnique({ where: { id: txId } });
  if (!existing) throw new NotFoundError("Transaction not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  if (input.accountId && input.accountId !== existing.accountId) {
    const targetAcc = await prisma.connectedAccount.findUnique({
      where: { id: input.accountId },
    });
    if (!targetAcc || targetAcc.userId !== userId) {
      throw new ForbiddenError("Invalid target account");
    }
  }

  const updated = await prisma.transaction.update({
    where: { id: txId },
    data: {
      ...(input.merchant !== undefined ? { merchant: input.merchant } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
      ...(input.date !== undefined ? { date: new Date(input.date) } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      ...(input.pending !== undefined ? { pending: input.pending } : {}),
      ...(input.isRecurring !== undefined ? { isRecurring: input.isRecurring } : {}),
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
      account: { select: { id: true, name: true, mask: true, isDemo: true } },
    },
  });

  // Learn user's category override for future auto-categorization
  if (input.categoryId && input.categoryId !== existing.categoryId) {
    const normalized = normalizeMerchantName(updated.merchant);
    if (normalized) {
      await prisma.merchantCategoryRule.upsert({
        where: {
          userId_normalizedMerchant: {
            userId,
            normalizedMerchant: normalized,
          },
        },
        update: { categoryId: input.categoryId },
        create: {
          userId,
          normalizedMerchant: normalized,
          categoryId: input.categoryId,
        },
      });
    }
  }

  return { ...updated, amount: Number(updated.amount) };
}

export async function deleteTransaction(userId: string, txId: string) {
  const existing = await prisma.transaction.findUnique({ where: { id: txId } });
  if (!existing) throw new NotFoundError("Transaction not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  await prisma.transaction.delete({ where: { id: txId } });
  return { id: txId };
}

export async function exportTransactionsCsv(
  userId: string,
  filters: TransactionFiltersInput
): Promise<string> {
  const where = buildWhereClause(userId, filters);
  const items = await prisma.transaction.findMany({
    where,
    include: {
      category: { select: { name: true } },
      account: { select: { name: true } },
    },
    orderBy: { date: "desc" },
    take: 5000,
  });

  const headers = [
    "Date",
    "Merchant",
    "Description",
    "Category",
    "Account",
    "Type",
    "Amount",
    "Currency",
    "Pending",
    "Source",
    "Notes",
  ];

  const rows = items.map((t) => [
    t.date.toISOString().split("T")[0],
    t.merchant,
    t.description,
    t.category?.name ?? "Uncategorized",
    t.account.name,
    t.type,
    Number(t.amount).toFixed(2),
    t.currency,
    t.pending ? "Yes" : "No",
    t.source,
    t.notes ?? "",
  ]);

  return toCsv(headers, rows);
}

export async function importStatementTransactions(
  userId: string,
  accountId: string,
  rows: Array<{
    date: string;
    merchant: string;
    description: string;
    amount: number;
    type: TransactionType;
  }>
) {
  const account = await prisma.connectedAccount.findUnique({
    where: { id: accountId },
  });
  if (!account) throw new NotFoundError("Account not found");
  if (account.userId !== userId) throw new ForbiddenError();

  // Fetch existing transactions in date window for idempotent deduplication
  const dates = rows.map((r) => new Date(r.date).getTime()).filter(Number.isFinite);
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  minDate.setDate(minDate.getDate() - 1);
  maxDate.setDate(maxDate.getDate() + 1);

  const existing = await prisma.transaction.findMany({
    where: {
      userId,
      accountId,
      date: { gte: minDate, lte: maxDate },
    },
    select: { date: true, amount: true, type: true, description: true },
  });

  const existingKeys = new Set(
    existing.map(
      (e) =>
        `${e.date.toISOString().split("T")[0]}|${Number(e.amount).toFixed(2)}|${e.type}|${e.description.trim().toLowerCase()}`
    )
  );

  let importedCount = 0;
  let skippedDuplicates = 0;

  for (const row of rows) {
    const parsedDate = new Date(row.date);
    if (Number.isNaN(parsedDate.getTime())) continue;

    const key = `${parsedDate.toISOString().split("T")[0]}|${row.amount.toFixed(2)}|${row.type}|${row.description.trim().toLowerCase()}`;
    if (existingKeys.has(key)) {
      skippedDuplicates += 1;
      continue;
    }
    existingKeys.add(key);

    const categoryId = await resolveCategoryIdForTransaction(
      userId,
      row.merchant,
      row.description,
      row.type
    );

    await prisma.transaction.create({
      data: {
        userId,
        accountId,
        merchant: row.merchant,
        description: row.description,
        amount: row.amount,
        currency: account.currency,
        date: parsedDate,
        postedDate: parsedDate,
        categoryId,
        type: row.type,
        pending: false,
        source: "MANUAL",
        isDemo: false,
      },
    });
    importedCount += 1;
  }

  return { importedCount, skippedDuplicates };
}

