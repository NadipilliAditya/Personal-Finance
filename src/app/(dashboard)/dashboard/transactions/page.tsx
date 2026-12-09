"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  ArrowUpDown,
  Download,
  Edit2,
  Plus,
  Tag,
  Trash2,
  Upload,
} from "lucide-react";
import { parseStatementCsv, type ParsedStatementTx } from "@/lib/import/csv-statement";
import { transactionCreateSchema } from "@/lib/validation/schemas";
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
  SearchBar,
} from "@/components/shared/common";

interface CategoryItem {
  id: string;
  name: string;
  color: string;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
}

interface AccountItem {
  id: string;
  name: string;
  mask: string | null;
}

interface TransactionItem {
  id: string;
  accountId: string;
  merchant: string;
  description: string;
  amount: number;
  currency: string;
  date: string;
  categoryId: string | null;
  type: "INCOME" | "EXPENSE" | "TRANSFER";
  pending: boolean;
  notes: string | null;
  source: string;
  category: { id: string; name: string; color: string } | null;
  account: { id: string; name: string; mask: string | null };
}

type TxFormValues = z.input<typeof transactionCreateSchema>;

export default function TransactionsPage() {
  const [items, setItems] = React.useState<TransactionItem[]>([]);
  const [categories, setCategories] = React.useState<CategoryItem[]>([]);
  const [accounts, setAccounts] = React.useState<AccountItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Filters & Pagination
  const [search, setSearch] = React.useState("");
  const [categoryId, setCategoryId] = React.useState("");
  const [accountId, setAccountId] = React.useState("");
  const [type, setType] = React.useState("");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"date" | "amount">("date");
  const [sortOrder, setSortOrder] = React.useState<"asc" | "desc">("desc");
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);

  // Modals
  const [modalOpen, setModalOpen] = React.useState(false);
  const [editingTx, setEditingTx] = React.useState<TransactionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<TransactionItem | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Custom Category Modal
  const [catModalOpen, setCatModalOpen] = React.useState(false);
  const [newCatName, setNewCatName] = React.useState("");
  const [newCatColor, setNewCatColor] = React.useState("#0d9488");

  // CSV / PDF Statement Import Modal
  const [importOpen, setImportOpen] = React.useState(false);
  const [importAccountId, setImportAccountId] = React.useState("");
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [pdfPassword, setPdfPassword] = React.useState("");
  const [pdfNeedsPassword, setPdfNeedsPassword] = React.useState(false);
  const [pdfParsing, setPdfParsing] = React.useState(false);
  const [parsedRows, setParsedRows] = React.useState<ParsedStatementTx[]>([]);
  const [importSkipped, setImportSkipped] = React.useState(0);
  const [importing, setImporting] = React.useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<TxFormValues>({
    resolver: zodResolver(transactionCreateSchema),
  });

  const loadMetadata = React.useCallback(async () => {
    const [catRes, accRes] = await Promise.all([
      fetch("/api/categories"),
      fetch("/api/accounts"),
    ]);
    const catJson = await catRes.json();
    const accJson = await accRes.json();
    if (catJson.success) setCategories(catJson.data);
    if (accJson.success) setAccounts(accJson.data);
  }, []);

  const loadTransactions = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "15",
        sortBy,
        sortOrder,
      });
      if (search) params.set("search", search);
      if (categoryId) params.set("categoryId", categoryId);
      if (accountId) params.set("accountId", accountId);
      if (type) params.set("type", type);
      if (from) params.set("from", from);
      if (to) params.set("to", to);

      const res = await fetch(`/api/transactions?${params.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to load transactions");
      }
      setItems(json.data.items);
      setTotalPages(json.data.pagination.totalPages);
      setTotalCount(json.data.pagination.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load transactions");
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryId, accountId, type, from, to, sortBy, sortOrder]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadMetadata();
    });
    return () => {
      cancelled = true;
    };
  }, [loadMetadata]);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadTransactions();
    });
    return () => {
      cancelled = true;
    };
  }, [loadTransactions]);

  function openCreateModal() {
    setEditingTx(null);
    reset({
      accountId: accounts[0]?.id ?? "",
      merchant: "",
      description: "",
      amount: 0,
      type: "EXPENSE",
      categoryId: "",
      date: new Date().toISOString().split("T")[0],
      notes: "",
    });
    setModalOpen(true);
  }

  function openEditModal(tx: TransactionItem) {
    setEditingTx(tx);
    reset({
      accountId: tx.accountId,
      merchant: tx.merchant,
      description: tx.description,
      amount: tx.amount,
      type: tx.type,
      categoryId: tx.categoryId ?? "",
      date: new Date(tx.date).toISOString().split("T")[0],
      notes: tx.notes ?? "",
    });
    setModalOpen(true);
  }

  async function onSubmitTx(values: TxFormValues) {
    setSubmitting(true);
    try {
      const payload = {
        ...values,
        categoryId: values.categoryId || null,
        notes: values.notes || null,
      };
      const url = editingTx
        ? `/api/transactions/${editingTx.id}`
        : "/api/transactions";
      const method = editingTx ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || "Failed to save transaction");
        return;
      }

      toast.success(editingTx ? "Transaction updated" : "Transaction added");
      setModalOpen(false);
      loadTransactions();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteTx() {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/transactions/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Transaction deleted");
        setDeleteTarget(null);
        loadTransactions();
      } else {
        toast.error("Failed to delete transaction");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickCategoryChange(txId: string, newCatId: string) {
    const res = await fetch(`/api/transactions/${txId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId: newCatId || null }),
    });
    if (res.ok) {
      toast.success("Category updated & rule saved");
      loadTransactions();
    } else {
      toast.error("Failed to update category");
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newCatName.trim(),
        color: newCatColor,
        type: "EXPENSE",
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      toast.success("Custom category created");
      setNewCatName("");
      setCatModalOpen(false);
      loadMetadata();
    } else {
      toast.error(json?.error?.message || "Failed to create category");
    }
  }

  function handleExportCsv() {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (categoryId) params.set("categoryId", categoryId);
    if (accountId) params.set("accountId", accountId);
    if (type) params.set("type", type);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const link = document.createElement("a");
    link.href = `/api/transactions/export?${params.toString()}`;
    link.download = "";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function previewPdfFile(file: File, password?: string) {
    setPdfParsing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", "preview");
      if (password) formData.append("password", password);

      const res = await fetch("/api/transactions/import-pdf", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json?.error?.message || "Failed to parse PDF";
        if (/password/i.test(msg)) {
          setPdfNeedsPassword(true);
        }
        toast.error(msg);
        setParsedRows([]);
        return;
      }

      setPdfNeedsPassword(false);
      setParsedRows(json.data.transactions ?? []);
      setImportSkipped(0);
    } finally {
      setPdfParsing(false);
    }
  }

  async function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);
    setParsedRows([]);
    setPdfNeedsPassword(false);

    if (!importAccountId && accounts[0]?.id) {
      setImportAccountId(accounts[0].id);
    }

    if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
      await previewPdfFile(file, pdfPassword);
      return;
    }

    const text = await file.text();
    const parsed = parseStatementCsv(text);
    setParsedRows(parsed.transactions);
    setImportSkipped(parsed.skippedRows);
    if (parsed.transactions.length === 0) {
      toast.error("No valid transactions detected in this CSV file");
    }
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!importAccountId || parsedRows.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: importAccountId,
          rows: parsedRows.slice(0, 2000),
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success(
          `Imported ${json.data.importedCount} transaction(s)` +
            (json.data.skippedDuplicates > 0
              ? ` (${json.data.skippedDuplicates} duplicates skipped)`
              : "")
        );
        setImportOpen(false);
        setParsedRows([]);
        loadTransactions();
      } else {
        toast.error(json?.error?.message || "Failed to import CSV");
      }
    } finally {
      setImporting(false);
    }
  }

  function toggleSort(field: "date" | "amount") {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description={`${totalCount} total transactions`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setCatModalOpen(true)}>
              <Tag className="h-4 w-4" />
              New Category
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={accounts.length === 0}
              onClick={() => {
                setImportAccountId(accounts[0]?.id ?? "");
                setImportFile(null);
                setPdfPassword("");
                setPdfNeedsPassword(false);
                setParsedRows([]);
                setImportSkipped(0);
                setImportOpen(true);
              }}
            >
              <Upload className="h-4 w-4" />
              Import CSV / PDF
            </Button>
            <Button size="sm" onClick={openCreateModal} disabled={accounts.length === 0}>
              <Plus className="h-4 w-4" />
              Add Transaction
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <SearchBar
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search merchant or notes..."
            className="lg:col-span-2"
          />

          <Select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by account"
          >
            <option value="">All Accounts</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by type"
          >
            <option value="">All Types</option>
            <option value="EXPENSE">Expense</option>
            <option value="INCOME">Income</option>
            <option value="TRANSFER">Transfer</option>
          </Select>

          <div className="flex items-center gap-1">
            <Input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              aria-label="From date"
            />
            <Input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              aria-label="To date"
            />
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTransactions} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No matching transactions"
          description="Try adjusting your filters or add a new manual transaction."
          action={
            accounts.length > 0 ? (
              <Button size="sm" onClick={openCreateModal}>
                Add Transaction
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--muted)]/50 text-xs text-[var(--muted-foreground)]">
                  <tr>
                    <th className="px-4 py-3 font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("date")}
                        className="inline-flex items-center gap-1 hover:text-[var(--foreground)] cursor-pointer"
                      >
                        Date <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 font-medium">Merchant</th>
                    <th className="px-4 py-3 font-medium">Category</th>
                    <th className="px-4 py-3 font-medium">Account</th>
                    <th className="px-4 py-3 text-right font-medium">
                      <button
                        type="button"
                        onClick={() => toggleSort("amount")}
                        className="inline-flex items-center gap-1 hover:text-[var(--foreground)] cursor-pointer"
                      >
                        Amount <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {items.map((tx) => (
                    <tr
                      key={tx.id}
                      className="hover:bg-[var(--muted)]/30 transition-colors"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--muted-foreground)]">
                        {new Date(tx.date).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{tx.merchant}</div>
                        {tx.notes && (
                          <div className="text-xs text-[var(--muted-foreground)] truncate max-w-xs">
                            {tx.notes}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={tx.categoryId ?? ""}
                          onChange={(e) =>
                            handleQuickCategoryChange(tx.id, e.target.value)
                          }
                          className="h-7 w-40 text-xs"
                          aria-label={`Category for ${tx.merchant}`}
                        >
                          <option value="">Uncategorized</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-[var(--muted-foreground)]">
                        {tx.account.name}
                        {tx.account.mask ? ` ••••${tx.account.mask}` : ""}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums ${
                          tx.type === "INCOME"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : ""
                        }`}
                      >
                        {tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : ""}
                        <CurrencyDisplay
                          amount={tx.amount}
                          currency={tx.currency}
                        />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(tx)}
                            aria-label="Edit transaction"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(tx)}
                            aria-label="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {items.map((tx) => (
              <Card key={tx.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{tx.merchant}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {new Date(tx.date).toLocaleDateString()} &middot;{" "}
                        {tx.account.name}
                      </p>
                    </div>
                    <p
                      className={`font-semibold tabular-nums ${
                        tx.type === "INCOME" ? "text-emerald-600" : ""
                      }`}
                    >
                      {tx.type === "INCOME" ? "+" : "-"}
                      <CurrencyDisplay amount={tx.amount} currency={tx.currency} />
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <Badge>{tx.category?.name ?? "Uncategorized"}</Badge>
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEditModal(tx)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(tx)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Add/Edit Transaction Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTx ? "Edit Transaction" : "Add Transaction"}
      >
        <form onSubmit={handleSubmit(onSubmitTx)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="merchant">Merchant / Name</Label>
              <Input id="merchant" placeholder="Whole Foods" {...register("merchant")} />
              {errors.merchant && (
                <p className="text-xs text-rose-500">{errors.merchant.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="amount">Amount</Label>
              <Input
                id="amount"
                type="number"
                step="0.01"
                placeholder="0.00"
                {...register("amount")}
              />
              {errors.amount && (
                <p className="text-xs text-rose-500">{errors.amount.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="type">Type</Label>
              <Select id="type" {...register("type")}>
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
                <option value="TRANSFER">Transfer</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="date">Date</Label>
              <Input id="date" type="date" {...register("date")} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="accountId">Account</Label>
              <Select id="accountId" {...register("accountId")}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="categoryId">Category (auto if blank)</Label>
              <Select id="categoryId" {...register("categoryId")}>
                <option value="">Auto-categorize</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="notes">Notes</Label>
            <Input
              id="notes"
              placeholder="Optional notes..."
              {...register("notes")}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving..." : editingTx ? "Save Changes" : "Add Transaction"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* New Custom Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title="Create Custom Category"
      >
        <form onSubmit={handleCreateCategory} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="catName">Category Name</Label>
            <Input
              id="catName"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g. Pet Care"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="catColor">Badge Color</Label>
            <Input
              id="catColor"
              type="color"
              value={newCatColor}
              onChange={(e) => setNewCatColor(e.target.value)}
              className="h-10 w-20 p-1"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCatModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Create Category</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTx}
        title="Delete Transaction"
        message={`Are you sure you want to delete "${deleteTarget?.merchant}"? This action cannot be undone.`}
        confirmLabel="Delete"
        loading={submitting}
      />

      {/* Bank Statement CSV / PDF Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Bank Statement (CSV / PDF)"
        description="Upload a CSV or password-protected PDF statement from HDFC, SBI, ICICI, Axis, Kotak, or any bank. UPI/NEFT merchants are extracted and auto-categorized."
      >
        <form onSubmit={handleImportSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="importAccount">Target Account</Label>
            <Select
              id="importAccount"
              value={importAccountId}
              onChange={(e) => setImportAccountId(e.target.value)}
              required
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} {acc.mask ? `••••${acc.mask}` : ""}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="csvFile">Bank Statement File (.csv or .pdf)</Label>
            <Input
              id="csvFile"
              type="file"
              accept=".csv,text/csv,.pdf,application/pdf"
              onChange={handleCsvFileChange}
              required
            />
          </div>

          {(pdfNeedsPassword ||
            importFile?.name.toLowerCase().endsWith(".pdf")) && (
            <div className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 p-3">
              <Label htmlFor="pdfPassword">
                PDF Statement Password {pdfNeedsPassword ? "(Required)" : "(If encrypted)"}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="pdfPassword"
                  type="password"
                  value={pdfPassword}
                  onChange={(e) => setPdfPassword(e.target.value)}
                  placeholder="e.g. HDFC Customer ID or DOB"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!importFile || pdfParsing}
                  onClick={() => importFile && void previewPdfFile(importFile, pdfPassword)}
                >
                  {pdfParsing ? "Unlocking..." : "Unlock PDF"}
                </Button>
              </div>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Detected {parsedRows.length} valid transaction(s)
                {importSkipped > 0 ? ` (${importSkipped} non-transaction/header rows skipped)` : ""}
              </p>
              <div className="max-h-44 overflow-y-auto rounded-lg border border-[var(--border)] text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-[var(--border)] bg-[var(--muted)]/60">
                    <tr>
                      <th className="px-2.5 py-1.5">Date</th>
                      <th className="px-2.5 py-1.5">Merchant</th>
                      <th className="px-2.5 py-1.5">Type</th>
                      <th className="px-2.5 py-1.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedRows.slice(0, 6).map((row, idx) => (
                      <tr key={idx} className="border-b border-[var(--border)] last:border-0">
                        <td className="px-2.5 py-1.5 whitespace-nowrap">{row.date}</td>
                        <td className="px-2.5 py-1.5 truncate max-w-[140px]">{row.merchant}</td>
                        <td className="px-2.5 py-1.5">{row.type}</td>
                        <td className="px-2.5 py-1.5 text-right font-medium">
                          {row.amount.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={importing || parsedRows.length === 0 || !importAccountId}
            >
              {importing
                ? "Importing..."
                : `Import ${parsedRows.length > 0 ? parsedRows.length : ""} Transactions`}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

