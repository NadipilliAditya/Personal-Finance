"use client";

import * as React from "react";
import { toast } from "sonner";
import { Calendar, Plus, Repeat, Sparkles, Trash2 } from "lucide-react";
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

interface RecurringItem {
  id: string;
  merchant: string;
  amount: number;
  frequency: "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";
  nextExpectedDate: string;
  isActive: boolean;
  isManual: boolean;
  category: { id: string; name: string; color: string } | null;
  account: { id: string; name: string } | null;
}

export default function RecurringPage() {
  const [items, setItems] = React.useState<RecurringItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [detecting, setDetecting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Add modal
  const [modalOpen, setModalOpen] = React.useState(false);
  const [merchant, setMerchant] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [frequency, setFrequency] = React.useState<"WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY">("MONTHLY");
  const [nextDate, setNextDate] = React.useState(
    new Date().toISOString().split("T")[0]
  );
  const [deleteTarget, setDeleteTarget] = React.useState<RecurringItem | null>(null);

  const loadRecurring = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/recurring");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to load recurring items");
      }
      setItems(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load recurring items");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadRecurring();
    });
    return () => {
      cancelled = true;
    };
  }, [loadRecurring]);

  async function handleDetect() {
    setDetecting(true);
    try {
      const res = await fetch("/api/recurring/detect", { method: "POST" });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(`Detected ${json.data.detectedCount} new recurring pattern(s)`);
        loadRecurring();
      } else {
        toast.error("Detection failed");
      }
    } finally {
      setDetecting(false);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/recurring", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        merchant,
        amount: Number(amount),
        frequency,
        nextExpectedDate: nextDate,
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      toast.success("Recurring bill added");
      setModalOpen(false);
      setMerchant("");
      setAmount("");
      loadRecurring();
    } else {
      toast.error(json?.error?.message || "Failed to add recurring item");
    }
  }

  async function toggleActive(item: RecurringItem) {
    const res = await fetch(`/api/recurring/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    if (res.ok) {
      toast.success(item.isActive ? "Paused recurring item" : "Activated recurring item");
      loadRecurring();
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    const res = await fetch(`/api/recurring/${deleteTarget.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Recurring item removed");
      setDeleteTarget(null);
      loadRecurring();
    }
  }

  const activeItems = items.filter((i) => i.isActive);
  const monthlyEstimate = activeItems.reduce((sum, r) => {
    if (r.frequency === "WEEKLY") return sum + r.amount * 4.33;
    if (r.frequency === "QUARTERLY") return sum + r.amount / 3;
    if (r.frequency === "YEARLY") return sum + r.amount / 12;
    return sum + r.amount;
  }, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recurring & Subscriptions"
        description="Automatically detected bills, subscriptions, and upcoming charges"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDetect}
              disabled={detecting}
            >
              <Sparkles className="h-4 w-4" />
              {detecting ? "Scanning..." : "Detect Patterns"}
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Recurring
            </Button>
          </>
        }
      />

      {activeItems.length > 0 && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="text-xs text-[var(--muted-foreground)]">
                Estimated Monthly Recurring Total
              </p>
              <p className="text-2xl font-bold">
                <CurrencyDisplay amount={monthlyEstimate} />
              </p>
            </div>
            <Badge variant="info">{activeItems.length} active commitments</Badge>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadRecurring} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No recurring transactions yet"
          description="Click 'Detect Patterns' to scan your transaction history or add a subscription manually."
          action={
            <Button size="sm" onClick={handleDetect}>
              Detect Patterns
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {items.map((item) => (
            <Card key={item.id} className={!item.isActive ? "opacity-60" : ""}>
              <CardContent className="flex items-center justify-between gap-4 p-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-semibold">{item.merchant}</h3>
                    <Badge variant={item.isActive ? "success" : "default"}>
                      {item.frequency}
                    </Badge>
                  </div>
                  <p className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                    <Calendar className="h-3.5 w-3.5" />
                    Next expected:{" "}
                    {new Date(item.nextExpectedDate).toLocaleDateString()}
                  </p>
                  {item.category && (
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {item.category.name}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span className="text-lg font-bold tabular-nums">
                    <CurrencyDisplay amount={item.amount} />
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleActive(item)}
                    >
                      {item.isActive ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete ${item.merchant}`}
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Recurring Transaction"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rMerchant">Merchant / Subscription</Label>
            <Input
              id="rMerchant"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="e.g. Netflix"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rAmount">Amount</Label>
              <Input
                id="rAmount"
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rFreq">Frequency</Label>
              <Select
                id="rFreq"
                value={frequency}
                onChange={(e) =>
                  setFrequency(
                    e.target.value as "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY"
                  )
                }
              >
                <option value="WEEKLY">Weekly</option>
                <option value="MONTHLY">Monthly</option>
                <option value="QUARTERLY">Quarterly</option>
                <option value="YEARLY">Yearly</option>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rDate">Next Expected Date</Label>
            <Input
              id="rDate"
              type="date"
              value={nextDate}
              onChange={(e) => setNextDate(e.target.value)}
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
            <Button type="submit">Add Recurring</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Remove Recurring Item"
        message={`Remove "${deleteTarget?.merchant}" from recurring tracking?`}
        confirmLabel="Remove"
      />
    </div>
  );
}

