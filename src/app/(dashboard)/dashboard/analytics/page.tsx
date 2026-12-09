"use client";

import * as React from "react";
import {
  CalendarClock,
  Crown,
  Flame,
  Lightbulb,
  ReceiptText,
} from "lucide-react";
import type { DateRangePreset } from "@/lib/utils/format";
import { PageHeader } from "@/components/layout/dashboard-shell";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
} from "@/components/ui/primitives";
import {
  CurrencyDisplay,
  DateRangePicker,
  ErrorState,
  LoadingSkeleton,
} from "@/components/shared/common";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  ExpenseDonutChart,
  IncomeExpenseChart,
  SavingsChart,
  SpendingTrendChart,
} from "@/components/charts/dynamic-charts";

interface AnalyticsData {
  currency: string;
  kpis: {
    totalIncome: number;
    totalExpenses: number;
    savings: number;
    savingsRate: number;
  };
  monthlySeries: Array<{
    month: string;
    income: number;
    expenses: number;
    savings: number;
    savingsRate: number;
  }>;
  categoryBreakdown: Array<{
    name: string;
    color: string;
    value: number;
    percentage: number;
  }>;
  spendingTrend: Array<{ label: string; amount: number }>;
  accountComparison: Array<{
    id: string;
    name: string;
    balance: number;
    income: number;
    expenses: number;
  }>;
  metrics: {
    averageDailySpending: number;
    highestSpendingCategory: { name: string; value: number } | null;
    largestTransaction: {
      id: string;
      merchant: string;
      amount: number;
      date: string;
    } | null;
    transactionCount: number;
  };
  insights: Array<{
    id: string;
    title: string;
    description: string;
    severity: "info" | "positive" | "warning" | "alert";
  }>;
}

export default function AnalyticsPage() {
  const [preset, setPreset] = React.useState<DateRangePreset>("last_3_months");
  const [granularity, setGranularity] = React.useState<"daily" | "weekly" | "monthly">("monthly");
  const [customFrom, setCustomFrom] = React.useState("");
  const [customTo, setCustomTo] = React.useState("");
  const [data, setData] = React.useState<AnalyticsData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadAnalytics = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        range: preset,
        granularity,
      });
      if (preset === "custom" && customFrom) params.set("from", customFrom);
      if (preset === "custom" && customTo) params.set("to", customTo);

      const res = await fetch(`/api/analytics?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to load analytics");
      }
      setData(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [preset, granularity, customFrom, customTo]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadAnalytics();
    });
    return () => {
      cancelled = true;
    };
  }, [loadAnalytics]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Financial Analytics"
        description="Deep-dive into spending habits, cash flow, and savings trends"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={granularity}
              onChange={(e) =>
                setGranularity(e.target.value as "daily" | "weekly" | "monthly")
              }
              className="w-32"
              aria-label="Trend granularity"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Select>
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
        }
      />

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAnalytics} />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              title="Avg Daily Spending"
              value={data.metrics.averageDailySpending}
              currency={data.currency}
              icon={CalendarClock}
              subtitle="Per day in period"
            />
            <StatCard
              title="Top Spending Category"
              value={data.metrics.highestSpendingCategory?.value ?? 0}
              currency={data.currency}
              icon={Crown}
              subtitle={data.metrics.highestSpendingCategory?.name ?? "None"}
            />
            <StatCard
              title="Largest Expense"
              value={data.metrics.largestTransaction?.amount ?? 0}
              currency={data.currency}
              icon={Flame}
              subtitle={data.metrics.largestTransaction?.merchant ?? "None"}
            />
            <StatCard
              title="Savings Rate"
              value={data.kpis.savingsRate}
              isPercentage
              icon={ReceiptText}
              subtitle={`${data.metrics.transactionCount} transactions`}
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SpendingTrendChart
              data={data.spendingTrend}
              currency={data.currency}
            />
            <SavingsChart data={data.monthlySeries} currency={data.currency} />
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

          {/* Account Comparison & Insights */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Account Comparison</CardTitle>
                <CardDescription>
                  Inflows, outflows, and current balance by account
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-[var(--border)] text-sm">
                  {data.accountComparison.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between py-3"
                    >
                      <div>
                        <p className="font-medium">{acc.name}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          Balance:{" "}
                          <CurrencyDisplay
                            amount={acc.balance}
                            currency={data.currency}
                          />
                        </p>
                      </div>
                      <div className="text-right text-xs tabular-nums">
                        <p className="text-emerald-600 dark:text-emerald-400">
                          +<CurrencyDisplay amount={acc.income} currency={data.currency} />
                        </p>
                        <p className="text-rose-600 dark:text-rose-400">
                          -<CurrencyDisplay amount={acc.expenses} currency={data.currency} />
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-amber-500" />
                  <CardTitle>Calculated Financial Insights</CardTitle>
                </div>
                <CardDescription>
                  Rule-based comparisons derived from your database records
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.insights.map((ins) => (
                  <div
                    key={ins.id}
                    className="rounded-lg border border-[var(--border)] p-3 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between">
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
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}

