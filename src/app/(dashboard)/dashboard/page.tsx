"use client";

import * as React from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Landmark,
  Lightbulb,
  PiggyBank,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { DateRangePreset } from "@/lib/utils/format";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";
import {
  CurrencyDisplay,
  DateRangePicker,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/shared/common";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  ExpenseDonutChart,
  IncomeExpenseChart,
} from "@/components/charts/dynamic-charts";

interface DashboardData {
  currency: string;
  demoMode: boolean;
  kpis: {
    totalBalance: number;
    totalIncome: number;
    totalExpenses: number;
    savings: number;
    savingsRate: number;
    incomeChange: number;
    expenseChange: number;
    savingsChange: number;
  };
  monthlySeries: Array<{
    month: string;
    income: number;
    expenses: number;
    savings: number;
  }>;
  categoryBreakdown: Array<{
    categoryId: string;
    name: string;
    color: string;
    value: number;
    percentage: number;
  }>;
  recentTransactions: Array<{
    id: string;
    merchant: string;
    description: string;
    amount: number;
    type: "INCOME" | "EXPENSE" | "TRANSFER";
    date: string;
    category: { name: string; color: string } | null;
    account: { name: string; mask: string | null };
  }>;
  insights: Array<{
    id: string;
    title: string;
    description: string;
    severity: "info" | "positive" | "warning" | "alert";
  }>;
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardHomePage() {
  const { data: session } = useSession();
  const [preset, setPreset] = React.useState<DateRangePreset>("this_month");
  const [customFrom, setCustomFrom] = React.useState("");
  const [customTo, setCustomTo] = React.useState("");
  const [data, setData] = React.useState<DashboardData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ range: preset });
      if (preset === "custom" && customFrom) params.set("from", customFrom);
      if (preset === "custom" && customTo) params.set("to", customTo);

      const res = await fetch(`/api/dashboard?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to load dashboard");
      }
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [preset, customFrom, customTo]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadDashboard();
    });
    return () => {
      cancelled = true;
    };
  }, [loadDashboard]);

  const userName = session?.user?.name?.split(" ")[0] || "there";

  return (
    <div className="space-y-6">
      {/* Top Greeting & Date Filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {getGreeting()}, {userName}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
            Here&apos;s your financial overview.
          </p>
        </div>

        <DateRangePicker
          preset={preset}
          onPresetChange={setPreset}
          from={customFrom}
          to={customTo}
          onCustomChange={(f, t) => {
            setCustomFrom(f);
            setCustomTo(t);
          }}
        />
      </div>

      {loading ? (
        <LoadingSkeleton />
      ) : error ? (
        <ErrorState message={error} onRetry={loadDashboard} />
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Total Balance"
              value={data.kpis.totalBalance}
              currency={data.currency}
              icon={Landmark}
              subtitle="Across active accounts"
              tooltip="Sum of balances across all active connected and manual accounts."
            />
            <StatCard
              title="Total Income"
              value={data.kpis.totalIncome}
              currency={data.currency}
              change={data.kpis.incomeChange}
              subtitle="vs prior period"
              icon={TrendingUp}
              tooltip="Total inflows categorized as income within the selected date range."
            />
            <StatCard
              title="Total Expenses"
              value={data.kpis.totalExpenses}
              currency={data.currency}
              change={data.kpis.expenseChange}
              invertChangeColors
              subtitle="vs prior period"
              icon={TrendingDown}
              tooltip="Total outflows categorized as expenses within the selected date range."
            />
            <StatCard
              title="Net Savings"
              value={data.kpis.savings}
              currency={data.currency}
              change={data.kpis.savingsChange}
              subtitle={`${data.kpis.savingsRate.toFixed(1)}% savings rate`}
              icon={PiggyBank}
              tooltip="Income minus expenses. Savings Rate = (Savings / Income) × 100."
            />
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <IncomeExpenseChart
              data={data.monthlySeries}
              currency={data.currency}
            />
            <ExpenseDonutChart
              data={data.categoryBreakdown}
              totalExpenses={data.kpis.totalExpenses}
              currency={data.currency}
            />
          </div>

          {/* Insights + Recent Transactions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Insights */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <CardTitle>Financial Insights</CardTitle>
                </div>
                <CardDescription>
                  Calculated from your recent activity
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.insights.length === 0 ? (
                  <p className="text-sm text-[var(--muted-foreground)]">
                    Add more transactions to unlock comparative insights.
                  </p>
                ) : (
                  data.insights.map((ins) => (
                    <div
                      key={ins.id}
                      className="rounded-lg border border-[var(--border)] p-3 text-xs"
                    >
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-semibold">{ins.title}</span>
                        <Badge
                          variant={
                            ins.severity === "positive"
                              ? "success"
                              : ins.severity === "alert"
                                ? "danger"
                                : ins.severity === "warning"
                                  ? "warning"
                                  : "info"
                          }
                        >
                          {ins.severity}
                        </Badge>
                      </div>
                      <p className="text-[var(--muted-foreground)]">
                        {ins.description}
                      </p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Recent Transactions */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Transactions</CardTitle>
                  <CardDescription>Latest activity across accounts</CardDescription>
                </div>
                <Link href="/dashboard/transactions">
                  <Button variant="ghost" size="sm" className="gap-1">
                    View all
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </CardHeader>
              <CardContent>
                {data.recentTransactions.length === 0 ? (
                  <EmptyState
                    title="No transactions yet"
                    description="Connect a bank account, add a manual transaction, or enable Demo Mode in Settings."
                    action={
                      <Link href="/dashboard/transactions">
                        <Button size="sm">Add transaction</Button>
                      </Link>
                    }
                  />
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {data.recentTransactions.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--muted)]"
                            style={{
                              color: tx.category?.color || "var(--foreground)",
                            }}
                          >
                            {tx.type === "INCOME" ? (
                              <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {tx.merchant}
                            </p>
                            <p className="truncate text-xs text-[var(--muted-foreground)]">
                              {tx.category?.name ?? "Uncategorized"} &middot;{" "}
                              {tx.account.name}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={`text-sm font-semibold tabular-nums ${
                              tx.type === "INCOME"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : ""
                            }`}
                          >
                            {tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : ""}
                            <CurrencyDisplay
                              amount={tx.amount}
                              currency={data.currency}
                            />
                          </p>
                          <p className="text-xs text-[var(--muted-foreground)]">
                            {new Date(tx.date).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}

