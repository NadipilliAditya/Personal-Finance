"use client";

import dynamic from "next/dynamic";
import { Card, CardContent, CardHeader, Skeleton } from "@/components/ui/primitives";

function ChartSkeleton() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-56" />
      </CardHeader>
      <CardContent>
        <Skeleton className="h-72 w-full" />
      </CardContent>
    </Card>
  );
}

export const IncomeExpenseChart = dynamic(
  () => import("./finance-charts").then((m) => m.IncomeExpenseChart),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

export const ExpenseDonutChart = dynamic(
  () => import("./finance-charts").then((m) => m.ExpenseDonutChart),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

export const SpendingTrendChart = dynamic(
  () => import("./finance-charts").then((m) => m.SpendingTrendChart),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

export const SavingsChart = dynamic(
  () => import("./finance-charts").then((m) => m.SavingsChart),
  { ssr: false, loading: () => <ChartSkeleton /> }
);
