"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, Edit2, PiggyBank, Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/layout/dashboard-shell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  ConfirmationDialog,
  Input,
  Label,
  Modal,
  Select,
} from "@/components/ui/primitives";
import {
  CurrencyDisplay,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/shared/common";

interface BudgetItem {
  id: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string; color: string };
  amount: number;
  month: number;
  year: number;
  spent: number;
  remaining: number;
  overage: number;
  percentage: number;
  alertState: "SAFE" | "WARNING" | "NEAR_LIMIT" | "CRITICAL" | "EXCEEDED";
}

interface CategoryOption {
  id: string;
  name: string;
  type: string;
}

const ALERT_BADGE: Record<
  BudgetItem["alertState"],
  { label: string; variant: "success" | "warning" | "danger" | "info"; barColor: string }
> = {
  SAFE: { label: "On track", variant: "success", barColor: "bg-emerald-500" },
  WARNING: { label: "50%+ used", variant: "info", barColor: "bg-teal-500" },
  NEAR_LIMIT: { label: "75%+ used", variant: "warning", barColor: "bg-amber-500" },
  CRITICAL: { label: "90%+ used", variant: "danger", barColor: "bg-orange-600" },
  EXCEEDED: { label: "Exceeded", variant: "danger", barColor: "bg-rose-600" },
};

export default function BudgetsPage() {
  const now = new Date();
  const [month, setMonth] = React.useState(now.getMonth() + 1);
  const [year, setYear] = React.useState(now.getFullYear());
  const [budgets, setBudgets] = React.useState<BudgetItem[]>([]);
  const [categories, setCategories] = React.useState<CategoryOption[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<BudgetItem | null>(null);
  const [bName, setBName] = React.useState("");
  const [bCategoryId, setBCategoryId] = React.useState("");
  const [bAmount, setBAmount] = React.useState("");
  const [deleteTarget, setDeleteTarget] = React.useState<BudgetItem | null>(null);

  const loadBudgets = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bRes, cRes] = await Promise.all([
        fetch(`/api/budgets?month=${month}&year=${year}`),
        fetch("/api/categories"),
      ]);
      const bJson = await bRes.json();
      const cJson = await cRes.json();
      if (!bRes.ok || !bJson.success) {
        throw new Error(bJson?.error?.message || "Failed to load budgets");
      }
      setBudgets(bJson.data);
      if (cJson.success) {
        setCategories(
          cJson.data.filter((c: CategoryOption) => c.type === "EXPENSE")
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load budgets");
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadBudgets();
    });
    return () => {
      cancelled = true;
    };
  }, [loadBudgets]);

  function openCreate() {
    setEditing(null);
    setBName("");
    setBCategoryId(categories[0]?.id ?? "");
    setBAmount("500");
    setModalOpen(true);
  }

  function openEdit(item: BudgetItem) {
    setEditing(item);
    setBName(item.name);
    setBCategoryId(item.categoryId);
    setBAmount(String(item.amount));
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const url = editing ? `/api/budgets/${editing.id}` : "/api/budgets";
    const method = editing ? "PATCH" : "POST";
    const payload = editing
      ? { name: bName, amount: Number(bAmount) }
      : {
          name: bName || categories.find((c) => c.id === bCategoryId)?.name || "Budget",
          categoryId: bCategoryId,
          amount: Number(bAmount),
          month,
          year,
        };

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      toast.success(editing ? "Budget updated" : "Budget created");
      setModalOpen(false);
      loadBudgets();
    } else {
      toast.error(json?.error?.message || "Failed to save budget");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/budgets/${deleteTarget.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Budget deleted");
      setDeleteTarget(null);
      loadBudgets();
    } else {
      toast.error("Failed to delete budget");
    }
  }

  const totalLimit = budgets.reduce((s, b) => s + b.amount, 0);
  const totalSpent = budgets.reduce((s, b) => s + b.spent, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Budgets"
        description="Track category spending limits and threshold alerts"
        actions={
          <>
            <Select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-36"
              aria-label="Month"
            >
              {Array.from({ length: 12 }).map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2025, i, 1).toLocaleString("en-US", { month: "long" })}
                </option>
              ))}
            </Select>
            <Select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24"
              aria-label="Year"
            >
              {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
                (y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                )
              )}
            </Select>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create Budget
            </Button>
          </>
        }
      />

      {/* Summary Banner */}
      {budgets.length > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Total Monthly Budget
              </p>
              <p className="text-xl font-bold">
                <CurrencyDisplay amount={totalSpent} />{" "}
                <span className="text-sm font-normal text-[var(--muted-foreground)]">
                  of <CurrencyDisplay amount={totalLimit} /> spent
                </span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[var(--muted-foreground)]">
                Remaining Overall
              </p>
              <p className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                <CurrencyDisplay amount={Math.max(0, totalLimit - totalSpent)} />
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadBudgets} />
      ) : budgets.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          title="No budgets for this month"
          description="Set monthly spending limits per category to stay on top of your financial goals."
          action={
            <Button size="sm" onClick={openCreate}>
              Create your first budget
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {budgets.map((b) => {
            const meta = ALERT_BADGE[b.alertState];
            const barWidth = Math.min(100, b.percentage);

            return (
              <Card key={b.id}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: b.category.color }}
                        />
                        <h3 className="font-semibold">{b.name}</h3>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                        {b.category.name}
                      </p>
                    </div>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium">
                        <CurrencyDisplay amount={b.spent} /> spent
                      </span>
                      <span className="text-[var(--muted-foreground)]">
                        Limit: <CurrencyDisplay amount={b.amount} />
                      </span>
                    </div>

                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                      <div
                        className={`h-full rounded-full transition-all ${meta.barColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
                      <span>{b.percentage.toFixed(1)}% used</span>
                      {b.overage > 0 ? (
                        <span className="inline-flex items-center gap-1 font-medium text-rose-600">
                          <AlertTriangle className="h-3 w-3" />
                          Over by <CurrencyDisplay amount={b.overage} />
                        </span>
                      ) : (
                        <span>
                          <CurrencyDisplay amount={b.remaining} /> left
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex justify-end gap-1 border-t border-[var(--border)] pt-3">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(b)}
                      aria-label={`Edit ${b.name}`}
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(b)}
                      aria-label={`Delete ${b.name}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Budget" : "Create Monthly Budget"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bName">Budget Name</Label>
            <Input
              id="bName"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              placeholder="e.g. Dining Out"
              required
            />
          </div>

          {!editing && (
            <div className="space-y-1.5">
              <Label htmlFor="bCategory">Category</Label>
              <Select
                id="bCategory"
                value={bCategoryId}
                onChange={(e) => setBCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="bAmount">Monthly Limit</Label>
            <Input
              id="bAmount"
              type="number"
              step="1"
              min="1"
              value={bAmount}
              onChange={(e) => setBAmount(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">
              {editing ? "Save Changes" : "Create Budget"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Budget"
        message={`Remove the "${deleteTarget?.name}" budget?`}
        confirmLabel="Delete"
      />
    </div>
  );
}

