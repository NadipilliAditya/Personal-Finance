"use client";

import * as React from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  Inbox,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { formatCurrency, type DateRangePreset } from "@/lib/utils/format";
import { Button, Card, Input, Select, Skeleton } from "@/components/ui/primitives";

export function CurrencyDisplay({
  amount,
  currency = "USD",
  className,
  showSign = false,
  compact = false,
}: {
  amount: number;
  currency?: string;
  className?: string;
  showSign?: boolean;
  compact?: boolean;
}) {
  return (
    <span className={cn("tabular-nums", className)}>
      {formatCurrency(amount, currency, { showSign, compact })}
    </span>
  );
}

export function PercentageChange({
  value,
  invertColors = false,
  className,
}: {
  value: number;
  invertColors?: boolean;
  className?: string;
}) {
  const isPositive = value >= 0;
  const good = invertColors ? !isPositive : isPositive;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        good
          ? "text-emerald-600 dark:text-emerald-400"
          : "text-rose-600 dark:text-rose-400",
        className
      )}
    >
      {isPositive ? (
        <ArrowUpRight className="h-3.5 w-3.5" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" />
      )}
      {Math.abs(value).toFixed(1)}%
    </span>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--muted)] text-[var(--muted-foreground)]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--muted-foreground)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function ErrorState({
  message = "Something went wrong while loading this data.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="flex flex-col items-center justify-center border-rose-500/30 p-8 text-center">
      <AlertTriangle className="mb-2 h-8 w-8 text-rose-500" />
      <p className="text-sm font-medium">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry} className="mt-3">
          Try again
        </Button>
      )}
    </Card>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
      <div className="space-y-2.5">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
    </div>
  );
}

export function SearchBar({
  value,
  onChange,
  placeholder = "Search...",
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
        aria-label={placeholder}
      />
    </div>
  );
}

export function DateRangePicker({
  preset,
  onPresetChange,
  from,
  to,
  onCustomChange,
}: {
  preset: DateRangePreset;
  onPresetChange: (preset: DateRangePreset) => void;
  from?: string;
  to?: string;
  onCustomChange?: (from: string, to: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5">
        <Calendar className="h-4 w-4 text-[var(--muted-foreground)]" />
        <Select
          value={preset}
          onChange={(e) => onPresetChange(e.target.value as DateRangePreset)}
          className="w-40"
          aria-label="Date range"
        >
          <option value="this_month">This month</option>
          <option value="last_month">Last month</option>
          <option value="last_3_months">Last 3 months</option>
          <option value="this_year">This year</option>
          <option value="custom">Custom range</option>
        </Select>
      </div>
      {preset === "custom" && onCustomChange && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={from || ""}
            onChange={(e) => onCustomChange(e.target.value, to || "")}
            className="w-36"
            aria-label="Start date"
          />
          <span className="text-xs text-[var(--muted-foreground)]">to</span>
          <Input
            type="date"
            value={to || ""}
            onChange={(e) => onCustomChange(from || "", e.target.value)}
            className="w-36"
            aria-label="End date"
          />
        </div>
      )}
    </div>
  );
}

