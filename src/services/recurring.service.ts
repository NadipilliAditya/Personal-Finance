import { addDays, addMonths, addYears, differenceInDays } from "date-fns";
import { prisma } from "@/lib/db/prisma";
import { normalizeMerchantName } from "@/lib/categorization/engine";
import { ForbiddenError, NotFoundError } from "@/lib/security/errors";
import type { RecurringFrequency } from "@prisma/client";

export function classifyFrequency(avgIntervalDays: number): RecurringFrequency | null {
  if (avgIntervalDays >= 5 && avgIntervalDays <= 10) return "WEEKLY";
  if (avgIntervalDays >= 25 && avgIntervalDays <= 35) return "MONTHLY";
  if (avgIntervalDays >= 80 && avgIntervalDays <= 100) return "QUARTERLY";
  if (avgIntervalDays >= 350 && avgIntervalDays <= 380) return "YEARLY";
  return null;
}

export function advanceByFrequency(date: Date, freq: RecurringFrequency): Date {
  switch (freq) {
    case "WEEKLY":
      return addDays(date, 7);
    case "MONTHLY":
      return addMonths(date, 1);
    case "QUARTERLY":
      return addMonths(date, 3);
    case "YEARLY":
      return addYears(date, 1);
  }
}

export async function listRecurring(userId: string) {
  const items = await prisma.recurringTransaction.findMany({
    where: { userId },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
      account: { select: { id: true, name: true, mask: true } },
    },
    orderBy: [{ isActive: "desc" }, { nextExpectedDate: "asc" }],
  });

  return items.map((item) => ({
    ...item,
    amount: Number(item.amount),
  }));
}

export async function detectRecurringTransactions(userId: string) {
  const transactions = await prisma.transaction.findMany({
    where: { userId, type: "EXPENSE" },
    orderBy: { date: "asc" },
    take: 1000,
  });

  // Group by normalized merchant
  const groups = new Map<string, typeof transactions>();
  for (const tx of transactions) {
    const key = normalizeMerchantName(tx.merchant);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  let detectedCount = 0;
  const now = new Date();

  for (const [, group] of groups.entries()) {
    if (group.length < 2) continue;

    // Check amount consistency (within 15% of median)
    const amounts = group.map((g) => Number(g.amount)).sort((a, b) => a - b);
    const medianAmount = amounts[Math.floor(amounts.length / 2)];
    if (medianAmount <= 0) continue;

    const consistent = group.filter(
      (g) => Math.abs(Number(g.amount) - medianAmount) / medianAmount <= 0.15
    );
    if (consistent.length < 2) continue;

    // Calculate intervals in days
    const intervals: number[] = [];
    for (let i = 1; i < consistent.length; i++) {
      const diff = differenceInDays(consistent[i].date, consistent[i - 1].date);
      if (diff > 0) intervals.push(diff);
    }
    if (intervals.length === 0) continue;

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const frequency = classifyFrequency(avgInterval);
    if (!frequency) continue;

    const latest = consistent[consistent.length - 1];
    let nextExpected = advanceByFrequency(latest.date, frequency);
    while (nextExpected < now) {
      nextExpected = advanceByFrequency(nextExpected, frequency);
    }

    const existing = await prisma.recurringTransaction.findFirst({
      where: {
        userId,
        merchant: { equals: latest.merchant, mode: "insensitive" },
      },
    });

    if (!existing) {
      await prisma.recurringTransaction.create({
        data: {
          userId,
          accountId: latest.accountId,
          categoryId: latest.categoryId,
          merchant: latest.merchant,
          amount: Number(latest.amount),
          frequency,
          nextExpectedDate: nextExpected,
          lastPaidDate: latest.date,
          isActive: true,
          isManual: false,
          isDemo: latest.isDemo,
        },
      });
      detectedCount += 1;
    }

    await prisma.transaction.updateMany({
      where: { id: { in: consistent.map((c) => c.id) } },
      data: { isRecurring: true },
    });
  }

  return { detectedCount };
}

export async function createRecurring(
  userId: string,
  input: {
    merchant: string;
    amount: number;
    frequency: RecurringFrequency;
    nextExpectedDate: string;
    categoryId?: string | null;
    accountId?: string | null;
    isActive?: boolean;
  }
) {
  const created = await prisma.recurringTransaction.create({
    data: {
      userId,
      merchant: input.merchant,
      amount: input.amount,
      frequency: input.frequency,
      nextExpectedDate: new Date(input.nextExpectedDate),
      categoryId: input.categoryId ?? null,
      accountId: input.accountId ?? null,
      isActive: input.isActive ?? true,
      isManual: true,
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
      account: { select: { id: true, name: true, mask: true } },
    },
  });

  return { ...created, amount: Number(created.amount) };
}

export async function updateRecurring(
  userId: string,
  id: string,
  input: {
    merchant?: string;
    amount?: number;
    frequency?: RecurringFrequency;
    nextExpectedDate?: string;
    categoryId?: string | null;
    isActive?: boolean;
  }
) {
  const existing = await prisma.recurringTransaction.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError("Recurring transaction not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  const updated = await prisma.recurringTransaction.update({
    where: { id },
    data: {
      ...(input.merchant !== undefined ? { merchant: input.merchant } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(input.nextExpectedDate !== undefined
        ? { nextExpectedDate: new Date(input.nextExpectedDate) }
        : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
      account: { select: { id: true, name: true, mask: true } },
    },
  });

  return { ...updated, amount: Number(updated.amount) };
}

export async function deleteRecurring(userId: string, id: string) {
  const existing = await prisma.recurringTransaction.findUnique({ where: { id } });
  if (!existing) throw new NotFoundError("Recurring transaction not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  await prisma.recurringTransaction.delete({ where: { id } });
  return { id };
}

