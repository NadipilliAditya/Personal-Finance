"use client";

import * as React from "react";
import { HelpCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/primitives";
import { CurrencyDisplay, PercentageChange } from "@/components/shared/common";

export function StatCard({
  title,
  value,
  currency = "USD",
  change,
  invertChangeColors = false,
  subtitle,
  tooltip,
  icon: Icon,
  isPercentage = false,
}: {
  title: string;
  value: number;
  currency?: string;
  change?: number;
  invertChangeColors?: boolean;
  subtitle?: string;
  tooltip?: string;
  icon: React.ComponentType<{ className?: string }>;
  isPercentage?: boolean;
}) {
  return (
    <Card className="relative transition-shadow hover:shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--muted-foreground)]">
              {title}
            </span>
            {tooltip && (
              <span title={tooltip} className="cursor-help text-[var(--muted-foreground)]">
                <HelpCircle className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--muted)] text-[var(--foreground)]">
            <Icon className="h-4 w-4" />
          </div>
        </div>

        <div className="mt-3 text-2xl font-bold tracking-tight">
          {isPercentage ? (
            <span>{value.toFixed(1)}%</span>
          ) : (
            <CurrencyDisplay amount={value} currency={currency} />
          )}
        </div>

        <div className="mt-2 flex items-center gap-2">
          {change !== undefined && (
            <PercentageChange value={change} invertColors={invertChangeColors} />
          )}
          {subtitle && (
            <span className="text-xs text-[var(--muted-foreground)]">
              {subtitle}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

