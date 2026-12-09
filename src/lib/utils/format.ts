import {
  endOfMonth,
  endOfYear,
  startOfMonth,
  startOfYear,
  subMonths,
} from "date-fns";

export type DateRangePreset =
  | "this_month"
  | "last_month"
  | "last_3_months"
  | "this_year"
  | "custom";

export interface ResolvedDateRange {
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  preset: DateRangePreset;
}

export function formatCurrency(
  amount: number | string,
  currency = "USD",
  options?: { compact?: boolean; showSign?: boolean }
): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  const safeNum = Number.isFinite(num) ? num : 0;

  const formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    notation: options?.compact ? "compact" : "standard",
    maximumFractionDigits: options?.compact ? 1 : 2,
    signDisplay: options?.showSign ? "exceptZero" : "auto",
  });

  return formatter.format(safeNum);
}

export function formatPercentage(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return "0.0%";
  return `${value.toFixed(decimals)}%`;
}

export function calculatePercentageChange(
  current: number,
  previous: number
): number {
  if (previous === 0) {
    if (current === 0) return 0;
    return current > 0 ? 100 : -100;
  }
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function calculateSavingsRate(income: number, expenses: number): number {
  if (income <= 0) return 0;
  const savings = income - expenses;
  return (savings / income) * 100;
}

export function resolveDateRange(
  preset: DateRangePreset = "this_month",
  customFrom?: string | null,
  customTo?: string | null,
  now: Date = new Date()
): ResolvedDateRange {
  let from: Date;
  let to: Date;
  let prevFrom: Date;
  let prevTo: Date;

  switch (preset) {
    case "last_month": {
      const target = subMonths(now, 1);
      from = startOfMonth(target);
      to = endOfMonth(target);
      const prevTarget = subMonths(now, 2);
      prevFrom = startOfMonth(prevTarget);
      prevTo = endOfMonth(prevTarget);
      break;
    }
    case "last_3_months": {
      from = startOfMonth(subMonths(now, 2));
      to = endOfMonth(now);
      prevFrom = startOfMonth(subMonths(now, 5));
      prevTo = endOfMonth(subMonths(now, 3));
      break;
    }
    case "this_year": {
      from = startOfYear(now);
      to = endOfYear(now);
      const lastYear = subMonths(now, 12);
      prevFrom = startOfYear(lastYear);
      prevTo = endOfYear(lastYear);
      break;
    }
    case "custom": {
      const parsedFrom = customFrom ? new Date(customFrom) : startOfMonth(now);
      const parsedTo = customTo ? new Date(customTo) : endOfMonth(now);
      from = Number.isNaN(parsedFrom.getTime()) ? startOfMonth(now) : parsedFrom;
      to = Number.isNaN(parsedTo.getTime()) ? endOfMonth(now) : parsedTo;
      if (from > to) {
        const tmp = from;
        from = to;
        to = tmp;
      }
      const durationMs = Math.max(to.getTime() - from.getTime(), 86_400_000);
      prevTo = new Date(from.getTime() - 1);
      prevFrom = new Date(prevTo.getTime() - durationMs);
      break;
    }
    case "this_month":
    default: {
      from = startOfMonth(now);
      to = endOfMonth(now);
      const lastMonth = subMonths(now, 1);
      prevFrom = startOfMonth(lastMonth);
      prevTo = endOfMonth(lastMonth);
      break;
    }
  }

  return { from, to, prevFrom, prevTo, preset };
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? "" : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}

