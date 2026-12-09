import { endOfMonth, startOfMonth } from "date-fns";
import { prisma } from "@/lib/db/prisma";
import { ConflictError, ForbiddenError, NotFoundError } from "@/lib/security/errors";

export type BudgetAlertState = "SAFE" | "WARNING" | "NEAR_LIMIT" | "CRITICAL" | "EXCEEDED";

export function computeBudgetAlertState(percentage: number): BudgetAlertState {
  if (percentage >= 100) return "EXCEEDED";
  if (percentage >= 90) return "CRITICAL";
  if (percentage >= 75) return "NEAR_LIMIT";
  if (percentage >= 50) return "WARNING";
  return "SAFE";
}

export async function listBudgets(userId: string, month: number, year: number) {
  const from = startOfMonth(new Date(year, month - 1, 1));
  const to = endOfMonth(from);

  const [budgets, spentRows] = await Promise.all([
    prisma.budget.findMany({
      where: { userId, month, year },
      include: {
        category: { select: { id: true, name: true, color: true, icon: true } },
        account: { select: { id: true, name: true, mask: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId", "accountId"],
      where: {
        userId,
        type: "EXPENSE",
        date: { gte: from, lte: to },
      },
      _sum: { amount: true },
    }),
  ]);

  return budgets.map((b) => {
    const spent = spentRows
      .filter(
        (r) =>
          r.categoryId === b.categoryId &&
          (!b.accountId || r.accountId === b.accountId)
      )
      .reduce((acc, r) => acc + Number(r._sum.amount ?? 0), 0);

    const limit = Number(b.amount);
    const remaining = Math.max(0, limit - spent);
    const percentage = limit > 0 ? (spent / limit) * 100 : 0;

    return {
      id: b.id,
      name: b.name,
      categoryId: b.categoryId,
      category: b.category,
      accountId: b.accountId,
      account: b.account,
      amount: limit,
      month: b.month,
      year: b.year,
      isDemo: b.isDemo,
      spent: Number(spent.toFixed(2)),
      remaining: Number(remaining.toFixed(2)),
      overage: spent > limit ? Number((spent - limit).toFixed(2)) : 0,
      percentage: Number(percentage.toFixed(1)),
      alertState: computeBudgetAlertState(percentage),
    };
  });
}

export async function createBudget(
  userId: string,
  input: {
    name: string;
    categoryId: string;
    accountId?: string | null;
    amount: number;
    month: number;
    year: number;
  }
) {
  const existing = await prisma.budget.findFirst({
    where: {
      userId,
      categoryId: input.categoryId,
      month: input.month,
      year: input.year,
      accountId: input.accountId ?? null,
    },
  });
  if (existing) {
    throw new ConflictError("A budget for this category and month already exists");
  }

  const budget = await prisma.budget.create({
    data: {
      userId,
      name: input.name,
      categoryId: input.categoryId,
      accountId: input.accountId ?? null,
      amount: input.amount,
      month: input.month,
      year: input.year,
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
    },
  });

  return { ...budget, amount: Number(budget.amount) };
}

export async function updateBudget(
  userId: string,
  budgetId: string,
  input: { name?: string; amount?: number; accountId?: string | null }
) {
  const existing = await prisma.budget.findUnique({ where: { id: budgetId } });
  if (!existing) throw new NotFoundError("Budget not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  const updated = await prisma.budget.update({
    where: { id: budgetId },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
    },
    include: {
      category: { select: { id: true, name: true, color: true, icon: true } },
    },
  });

  return { ...updated, amount: Number(updated.amount) };
}

export async function deleteBudget(userId: string, budgetId: string) {
  const existing = await prisma.budget.findUnique({ where: { id: budgetId } });
  if (!existing) throw new NotFoundError("Budget not found");
  if (existing.userId !== userId) throw new ForbiddenError();

  await prisma.budget.delete({ where: { id: budgetId } });
  return { id: budgetId };
}

