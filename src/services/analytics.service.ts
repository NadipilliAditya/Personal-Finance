import {
  differenceInDays,
  endOfMonth,
  format,
  startOfMonth,
  subMonths,
} from "date-fns";
import { prisma } from "@/lib/db/prisma";
import {
  calculatePercentageChange,
  calculateSavingsRate,
  formatCurrency,
  resolveDateRange,
  type DateRangePreset,
} from "@/lib/utils/format";
import { listBudgets } from "./budget.service";

export interface FinancialInsight {
  id: string;
  title: string;
  description: string;
  severity: "info" | "positive" | "warning" | "alert";
}

export async function generateFinancialInsights(
  userId: string,
  currency = "USD"
): Promise<FinancialInsight[]> {
  const now = new Date();
  const curFrom = startOfMonth(now);
  const curTo = endOfMonth(now);
  const prevFrom = startOfMonth(subMonths(now, 1));
  const prevTo = endOfMonth(subMonths(now, 1));

  const [curByCat, prevByCat, curTotals, prevTotals, budgets, recurring, categories] =
    await Promise.all([
      prisma.transaction.groupBy({
        by: ["categoryId"],
        where: { userId, type: "EXPENSE", date: { gte: curFrom, lte: curTo } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ["categoryId"],
        where: { userId, type: "EXPENSE", date: { gte: prevFrom, lte: prevTo } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ["type"],
        where: { userId, date: { gte: curFrom, lte: curTo } },
        _sum: { amount: true },
      }),
      prisma.transaction.groupBy({
        by: ["type"],
        where: { userId, date: { gte: prevFrom, lte: prevTo } },
        _sum: { amount: true },
      }),
      listBudgets(userId, now.getMonth() + 1, now.getFullYear()),
      prisma.recurringTransaction.findMany({
        where: { userId, isActive: true },
      }),
      prisma.category.findMany({
        where: { OR: [{ userId }, { userId: null }] },
      }),
    ]);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const prevCatMap = new Map(
    prevByCat.map((r) => [r.categoryId ?? "other", Number(r._sum.amount ?? 0)])
  );

  const insights: FinancialInsight[] = [];

  // 1. Biggest category MoM increase or decrease
  let topMover: { name: string; pct: number; cur: number } | null = null;
  for (const row of curByCat) {
    const key = row.categoryId ?? "other";
    const curAmt = Number(row._sum.amount ?? 0);
    const prevAmt = prevCatMap.get(key) ?? 0;
    if (prevAmt > 20 && curAmt > 20) {
      const pct = calculatePercentageChange(curAmt, prevAmt);
      if (!topMover || Math.abs(pct) > Math.abs(topMover.pct)) {
        topMover = {
          name: row.categoryId ? catMap.get(row.categoryId) ?? "Other" : "Other",
          pct,
          cur: curAmt,
        };
      }
    }
  }

  if (topMover) {
    const direction = topMover.pct >= 0 ? "more" : "less";
    insights.push({
      id: "mom-category",
      title: `${topMover.name} spending shift`,
      description: `You spent ${Math.abs(topMover.pct).toFixed(0)}% ${direction} on ${topMover.name} this month compared to last month (${formatCurrency(topMover.cur, currency)}).`,
      severity: topMover.pct > 15 ? "warning" : topMover.pct < -5 ? "positive" : "info",
    });
  }

  // 2. Budget threshold insights
  const highBudget = budgets
    .filter((b) => b.percentage >= 75)
    .sort((a, b) => b.percentage - a.percentage)[0];
  if (highBudget) {
    insights.push({
      id: "budget-alert",
      title:
        highBudget.percentage >= 100
          ? `${highBudget.name} budget exceeded`
          : `${highBudget.name} budget near limit`,
      description: `You have used ${highBudget.percentage.toFixed(0)}% of your ${highBudget.name} budget (${formatCurrency(highBudget.spent, currency)} of ${formatCurrency(highBudget.amount, currency)}).`,
      severity: highBudget.percentage >= 100 ? "alert" : "warning",
    });
  }

  // 3. Savings rate delta
  const getAmt = (rows: typeof curTotals, type: string) =>
    Number(rows.find((r) => r.type === type)?._sum.amount ?? 0);

  const curIncome = getAmt(curTotals, "INCOME");
  const curExp = getAmt(curTotals, "EXPENSE");
  const prevIncome = getAmt(prevTotals, "INCOME");
  const prevExp = getAmt(prevTotals, "EXPENSE");

  const curRate = calculateSavingsRate(curIncome, curExp);
  const prevRate = calculateSavingsRate(prevIncome, prevExp);
  if (curIncome > 0 && prevIncome > 0) {
    const diff = curRate - prevRate;
    insights.push({
      id: "savings-rate",
      title: diff >= 0 ? "Savings rate improved" : "Savings rate dipped",
      description:
        diff >= 0
          ? `Your savings rate improved by ${diff.toFixed(1)} percentage points this month to ${curRate.toFixed(1)}%.`
          : `Your savings rate is ${Math.abs(diff).toFixed(1)} percentage points lower than last month (${curRate.toFixed(1)}%).`,
      severity: diff >= 0 ? "positive" : "warning",
    });
  }

  // 4. Recurring monthly commitment
  if (recurring.length > 0) {
    const monthlyRecurring = recurring.reduce((sum, r) => {
      const amt = Number(r.amount);
      if (r.frequency === "WEEKLY") return sum + amt * 4.33;
      if (r.frequency === "QUARTERLY") return sum + amt / 3;
      if (r.frequency === "YEARLY") return sum + amt / 12;
      return sum + amt;
    }, 0);

    insights.push({
      id: "recurring-total",
      title: "Active recurring commitments",
      description: `Your ${recurring.length} active recurring bills and subscriptions account for ${formatCurrency(monthlyRecurring, currency)}/month.`,
      severity: "info",
    });
  }

  return insights;
}

export async function getDashboardSummary(
  userId: string,
  rangePreset: DateRangePreset = "this_month",
  customFrom?: string | null,
  customTo?: string | null
) {
  const { from, to, prevFrom, prevTo } = resolveDateRange(
    rangePreset,
    customFrom,
    customTo
  );

  const sixMonthsStart = startOfMonth(subMonths(new Date(), 5));

  const [
    accountsAgg,
    curTotals,
    prevTotals,
    expenseByCat,
    categories,
    recentTransactions,
    sixMonthTxs,
    prefs,
    insights,
  ] = await Promise.all([
    prisma.connectedAccount.aggregate({
      where: { userId, isActive: true },
      _sum: { balance: true },
    }),
    prisma.transaction.groupBy({
      by: ["type"],
      where: { userId, date: { gte: from, lte: to } },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["type"],
      where: { userId, date: { gte: prevFrom, lte: prevTo } },
      _sum: { amount: true },
    }),
    prisma.transaction.groupBy({
      by: ["categoryId"],
      where: { userId, type: "EXPENSE", date: { gte: from, lte: to } },
      _sum: { amount: true },
    }),
    prisma.category.findMany({
      where: { OR: [{ userId }, { userId: null }] },
    }),
    prisma.transaction.findMany({
      where: { userId },
      include: {
        category: { select: { id: true, name: true, color: true, icon: true } },
        account: { select: { id: true, name: true, mask: true } },
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 8,
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        date: { gte: sixMonthsStart },
        type: { in: ["INCOME", "EXPENSE"] },
      },
      select: { amount: true, type: true, date: true },
      orderBy: { date: "asc" },
    }),
    prisma.userPreferences.findUnique({ where: { userId } }),
    generateFinancialInsights(userId),
  ]);

  const getSum = (rows: typeof curTotals, type: string) =>
    Number(rows.find((r) => r.type === type)?._sum.amount ?? 0);

  const totalBalance = Number(accountsAgg._sum.balance ?? 0);
  const totalIncome = getSum(curTotals, "INCOME");
  const totalExpenses = getSum(curTotals, "EXPENSE");
  const savings = totalIncome - totalExpenses;
  const savingsRate = calculateSavingsRate(totalIncome, totalExpenses);

  const prevIncome = getSum(prevTotals, "INCOME");
  const prevExpenses = getSum(prevTotals, "EXPENSE");
  const prevSavings = prevIncome - prevExpenses;

  // Monthly Income vs Expenses (last 6 months)
  const monthlyMap = new Map<
    string,
    { month: string; income: number; expenses: number; savings: number }
  >();
  for (let i = 5; i >= 0; i--) {
    const d = subMonths(new Date(), i);
    const key = format(d, "yyyy-MM");
    monthlyMap.set(key, {
      month: format(d, "MMM yyyy"),
      income: 0,
      expenses: 0,
      savings: 0,
    });
  }
  for (const tx of sixMonthTxs) {
    const key = format(tx.date, "yyyy-MM");
    const bucket = monthlyMap.get(key);
    if (!bucket) continue;
    if (tx.type === "INCOME") bucket.income += Number(tx.amount);
    if (tx.type === "EXPENSE") bucket.expenses += Number(tx.amount);
  }
  const monthlySeries = Array.from(monthlyMap.values()).map((b) => ({
    ...b,
    income: Number(b.income.toFixed(2)),
    expenses: Number(b.expenses.toFixed(2)),
    savings: Number((b.income - b.expenses).toFixed(2)),
    savingsRate: Number(calculateSavingsRate(b.income, b.expenses).toFixed(1)),
  }));

  // Expense Breakdown
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const categoryBreakdown = expenseByCat
    .map((row) => {
      const cat = row.categoryId ? catMap.get(row.categoryId) : null;
      const value = Number(row._sum.amount ?? 0);
      return {
        categoryId: row.categoryId ?? "uncategorized",
        name: cat?.name ?? "Uncategorized",
        color: cat?.color ?? "#64748b",
        value: Number(value.toFixed(2)),
        percentage:
          totalExpenses > 0
            ? Number(((value / totalExpenses) * 100).toFixed(1))
            : 0,
      };
    })
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  return {
    currency: prefs?.currency ?? "USD",
    demoMode: prefs?.demoMode ?? false,
    dateRange: {
      from: from.toISOString(),
      to: to.toISOString(),
    },
    kpis: {
      totalBalance: Number(totalBalance.toFixed(2)),
      totalIncome: Number(totalIncome.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      savings: Number(savings.toFixed(2)),
      savingsRate: Number(savingsRate.toFixed(1)),
      incomeChange: Number(calculatePercentageChange(totalIncome, prevIncome).toFixed(1)),
      expenseChange: Number(
        calculatePercentageChange(totalExpenses, prevExpenses).toFixed(1)
      ),
      savingsChange: Number(calculatePercentageChange(savings, prevSavings).toFixed(1)),
    },
    monthlySeries,
    categoryBreakdown,
    recentTransactions: recentTransactions.map((t) => ({
      ...t,
      amount: Number(t.amount),
    })),
    insights,
  };
}

export async function getDetailedAnalytics(
  userId: string,
  rangePreset: DateRangePreset = "last_3_months",
  customFrom?: string | null,
  customTo?: string | null,
  granularity: "daily" | "weekly" | "monthly" = "monthly"
) {
  const summary = await getDashboardSummary(userId, rangePreset, customFrom, customTo);
  const { from, to } = resolveDateRange(rangePreset, customFrom, customTo);

  const [txs, accounts] = await Promise.all([
    prisma.transaction.findMany({
      where: { userId, date: { gte: from, lte: to } },
      include: { account: { select: { id: true, name: true } } },
      orderBy: { date: "asc" },
    }),
    prisma.connectedAccount.findMany({
      where: { userId, isActive: true },
      select: { id: true, name: true, balance: true, type: true },
    }),
  ]);

  const expenses = txs.filter((t) => t.type === "EXPENSE");
  const daysCount = Math.max(1, differenceInDays(to, from) + 1);
  const avgDailySpending = summary.kpis.totalExpenses / daysCount;

  const largestTx = expenses.reduce<(typeof expenses)[0] | null>(
    (max, t) => (!max || Number(t.amount) > Number(max.amount) ? t : max),
    null
  );

  // Spending trend series by granularity
  const trendMap = new Map<string, number>();
  for (const tx of expenses) {
    const key =
      granularity === "daily"
        ? format(tx.date, "MMM dd")
        : granularity === "weekly"
          ? `Wk ${format(tx.date, "w, MMM")}`
          : format(tx.date, "MMM yyyy");
    trendMap.set(key, (trendMap.get(key) ?? 0) + Number(tx.amount));
  }
  const spendingTrend = Array.from(trendMap.entries()).map(([label, amount]) => ({
    label,
    amount: Number(amount.toFixed(2)),
  }));

  // Account comparison
  const accountComparison = accounts.map((acc) => {
    const accIncome = txs
      .filter((t) => t.accountId === acc.id && t.type === "INCOME")
      .reduce((s, t) => s + Number(t.amount), 0);
    const accExpense = txs
      .filter((t) => t.accountId === acc.id && t.type === "EXPENSE")
      .reduce((s, t) => s + Number(t.amount), 0);
    return {
      id: acc.id,
      name: acc.name,
      balance: Number(acc.balance),
      income: Number(accIncome.toFixed(2)),
      expenses: Number(accExpense.toFixed(2)),
    };
  });

  return {
    ...summary,
    metrics: {
      averageDailySpending: Number(avgDailySpending.toFixed(2)),
      highestSpendingCategory: summary.categoryBreakdown[0] ?? null,
      largestTransaction: largestTx
        ? {
            id: largestTx.id,
            merchant: largestTx.merchant,
            amount: Number(largestTx.amount),
            date: largestTx.date,
          }
        : null,
      transactionCount: txs.length,
    },
    spendingTrend,
    accountComparison,
  };
}

