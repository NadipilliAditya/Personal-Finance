import { describe, expect, it } from "vitest";
import {
  calculatePercentageChange,
  calculateSavingsRate,
  escapeCsvCell,
  resolveDateRange,
  toCsv,
} from "@/lib/utils/format";

describe("Financial Calculations & Date Utilities", () => {
  it("calculates savings rate safely and prevents division by zero", () => {
    expect(calculateSavingsRate(0, 500)).toBe(0);
    expect(calculateSavingsRate(-100, 50)).toBe(0);
    expect(calculateSavingsRate(5000, 3000)).toBeCloseTo(40, 2);
    expect(calculateSavingsRate(2000, 2500)).toBeCloseTo(-25, 2);
  });

  it("calculates percentage change accurately including zero baseline", () => {
    expect(calculatePercentageChange(150, 100)).toBeCloseTo(50, 2);
    expect(calculatePercentageChange(75, 100)).toBeCloseTo(-25, 2);
    expect(calculatePercentageChange(0, 0)).toBe(0);
    expect(calculatePercentageChange(200, 0)).toBe(100);
    expect(calculatePercentageChange(-50, 0)).toBe(-100);
  });

  it("resolves date range presets consistently", () => {
    const ref = new Date("2026-06-15T12:00:00Z");
    const thisMonth = resolveDateRange("this_month", null, null, ref);
    expect(thisMonth.from.getMonth()).toBe(5);
    expect(thisMonth.prevFrom.getMonth()).toBe(4);

    const last3 = resolveDateRange("last_3_months", null, null, ref);
    expect(last3.from.getMonth()).toBe(3); // April
    expect(last3.to.getMonth()).toBe(5); // June

    const custom = resolveDateRange(
      "custom",
      "2026-05-10",
      "2026-05-01",
      ref
    );
    // Swaps inverted dates
    expect(custom.from.getTime()).toBeLessThanOrEqual(custom.to.getTime());
  });

  it("escapes CSV cells per RFC 4180", () => {
    expect(escapeCsvCell("Whole Foods")).toBe("Whole Foods");
    expect(escapeCsvCell('Coffee, "Latte"')).toBe('"Coffee, ""Latte"""');
    const csv = toCsv(["Merchant", "Amount"], [["Starbucks, Inc", 6.5]]);
    expect(csv).toBe('Merchant,Amount\r\n"Starbucks, Inc",6.5');
  });
});

