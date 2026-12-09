"use client";

import * as React from "react";
import { signIn } from "next-auth/react";
import { usePlaidLink } from "react-plaid-link";
import { toast } from "sonner";
import {
  Building2,
  CreditCard,
  IndianRupee,
  Landmark,
  Mail,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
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

interface AccountItem {
  id: string;
  name: string;
  officialName: string | null;
  mask: string | null;
  type: string;
  subtype: string | null;
  currency: string;
  balance: number;
  availableBalance: number | null;
  isDemo: boolean;
  isPlaidLinked: boolean;
  lastSyncedAt: string | null;
  syncStatus: string;
  syncError: string | null;
  institution: { name: string } | null;
  transactionCount: number;
}

interface IndianBankFip {
  fipId: string;
  name: string;
  code: string;
}

export default function AccountsPage() {
  const [accounts, setAccounts] = React.useState<AccountItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(false);

  // Plaid Link state
  const [linkToken, setLinkToken] = React.useState<string | null>(null);
  const [plaidLoading, setPlaidLoading] = React.useState(false);

  // Manual account modal
  const [manualOpen, setManualOpen] = React.useState(false);
  const [mName, setMName] = React.useState("");
  const [mInst, setMInst] = React.useState("");
  const [mType, setMType] = React.useState("depository");
  const [mSubtype, setMSubtype] = React.useState("savings");
  const [mCurrency, setMCurrency] = React.useState("INR");
  const [mBalance, setMBalance] = React.useState("0");
  const [mMask, setMMask] = React.useState("");

  // Disconnect confirm
  const [disconnectTarget, setDisconnectTarget] = React.useState<AccountItem | null>(null);

  // RBI Account Aggregator (Indian Banks) modal
  const [aaOpen, setAaOpen] = React.useState(false);
  const [aaHandle, setAaHandle] = React.useState("");
  const [aaConfigured, setAaConfigured] = React.useState(false);
  const [indianFips, setIndianFips] = React.useState<IndianBankFip[]>([]);
  const [selectedFips, setSelectedFips] = React.useState<string[]>([]);
  const [aaSubmitting, setAaSubmitting] = React.useState(false);

  // Gmail Indian Bank Alert Auto-Sync
  const [gmailConnected, setGmailConnected] = React.useState(false);
  const [gmailSyncing, setGmailSyncing] = React.useState(false);

  const loadIndianFips = React.useCallback(async () => {
    try {
      const [fipsRes, gmailRes] = await Promise.all([
        fetch("/api/aa/fips"),
        fetch("/api/accounts/sync-gmail"),
      ]);
      const json = await fipsRes.json();
      if (fipsRes.ok && json.success) {
        setAaConfigured(Boolean(json.data.configured));
        setIndianFips(json.data.fips ?? []);
      }
      const gJson = await gmailRes.json();
      if (gmailRes.ok && gJson.success) {
        setGmailConnected(Boolean(gJson.data.connected));
      }
    } catch {
      // ignore optional preload errors
    }
  }, []);

  const loadAccounts = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/accounts");
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to load accounts");
      }
      setAccounts(json.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load accounts");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) {
        void loadAccounts();
        void loadIndianFips();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadAccounts, loadIndianFips]);

  const { open: openPlaid, ready: plaidReady } = usePlaidLink({
    token: linkToken,
    onSuccess: async (publicToken, metadata) => {
      try {
        const res = await fetch("/api/plaid/exchange-public-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            publicToken,
            institution: metadata.institution ?? undefined,
          }),
        });
        const json = await res.json();
        if (res.ok && json.success) {
          toast.success(`Connected ${json.data.accountsConnected} account(s)!`);
          loadAccounts();
        } else {
          toast.error(json?.error?.message || "Failed to connect bank account");
        }
      } catch {
        toast.error("Network error exchanging Plaid token");
      } finally {
        setLinkToken(null);
      }
    },
    onExit: () => {
      setLinkToken(null);
    },
  });

  React.useEffect(() => {
    if (linkToken && plaidReady) {
      openPlaid();
    }
  }, [linkToken, plaidReady, openPlaid]);

  async function handleConnectPlaid() {
    setPlaidLoading(true);
    try {
      const res = await fetch("/api/plaid/create-link-token", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(
          json?.error?.message ||
            "Plaid is not configured. Use Demo Mode or add a manual account."
        );
        return;
      }
      setLinkToken(json.data.linkToken);
    } catch {
      toast.error("Unable to initialize Plaid Link");
    } finally {
      setPlaidLoading(false);
    }
  }

  async function handleSync(accountId?: string) {
    setSyncing(true);
    try {
      const [plaidRes, aaRes] = await Promise.all([
        fetch("/api/accounts/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(accountId ? { accountId } : {}),
        }),
        accountId
          ? Promise.resolve(null)
          : fetch("/api/aa/sync", { method: "POST" }).catch(() => null),
      ]);
      const json = await plaidRes.json();
      const aaJson = aaRes ? await aaRes.json().catch(() => null) : null;
      if (plaidRes.ok && json.success) {
        const totalSynced =
          (json.data.syncedAccounts ?? 0) + (aaJson?.data?.accountsSynced ?? 0);
        const totalAdded =
          (json.data.addedTransactions ?? 0) + (aaJson?.data?.transactionsAdded ?? 0);
        toast.success(
          `Synced ${totalSynced} account(s), +${totalAdded} transactions`
        );
        loadAccounts();
      } else {
        toast.error(json?.error?.message || "Sync failed");
      }
    } finally {
      setSyncing(false);
    }
  }

  async function handleConnectIndianBank(e: React.FormEvent) {
    e.preventDefault();
    setAaSubmitting(true);
    try {
      const res = await fetch("/api/aa/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aaHandle,
          fipIds: selectedFips.length > 0 ? selectedFips : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(
          json?.error?.message || "Failed to initiate RBI Account Aggregator"
        );
        return;
      }
      toast.success("Redirecting to RBI Account Aggregator consent...");
      if (json.data?.redirectUrl) {
        window.location.assign(json.data.redirectUrl);
      }
    } catch {
      toast.error("Unable to connect to Account Aggregator");
    } finally {
      setAaSubmitting(false);
    }
  }

  function toggleFip(fipId: string) {
    setSelectedFips((prev) =>
      prev.includes(fipId) ? prev.filter((id) => id !== fipId) : [...prev, fipId]
    );
  }

  async function handleGmailSync() {
    if (!gmailConnected) {
      await signIn("google", { callbackUrl: "/dashboard/accounts?gmail_sync=1" });
      return;
    }

    setGmailSyncing(true);
    try {
      const res = await fetch("/api/accounts/sync-gmail", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json?.error?.message || "Failed to scan Gmail bank alerts");
        if (res.status === 400) {
          await signIn("google", {
            callbackUrl: "/dashboard/accounts?gmail_sync=1",
          });
        }
        return;
      }
      toast.success(
        `Scanned ${json.data.scannedEmails} emails: ${json.data.discoveredAccounts} bank(s), +${json.data.addedTransactions} transaction(s)`
      );
      loadAccounts();
    } catch {
      toast.error("Unable to sync Gmail bank alerts");
    } finally {
      setGmailSyncing(false);
    }
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: mName,
        institutionName: mInst || "Manual Bank",
        type: mType,
        subtype: mType === "credit" ? "credit card" : mSubtype,
        currency: mCurrency,
        balance: Number(mBalance),
        mask: mMask || undefined,
      }),
    });
    const json = await res.json();
    if (res.ok && json.success) {
      toast.success("Manual account added");
      setManualOpen(false);
      setMName("");
      setMInst("");
      setMBalance("0");
      setMMask("");
      loadAccounts();
    } else {
      toast.error(json?.error?.message || "Failed to add account");
    }
  }

  async function handleDisconnect() {
    if (!disconnectTarget) return;
    const res = await fetch(`/api/accounts/${disconnectTarget.id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success("Account disconnected");
      setDisconnectTarget(null);
      loadAccounts();
    } else {
      toast.error("Failed to disconnect account");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Connected Accounts"
        description="Manage Plaid-linked banks and manual financial accounts"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleSync()}
              disabled={syncing}
            >
              <RefreshCw className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
              Sync All
            </Button>
            <Button variant="outline" size="sm" onClick={() => setManualOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Indian / Manual Bank
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleGmailSync}
              disabled={gmailSyncing}
            >
              <Mail className="h-4 w-4" />
              {gmailSyncing
                ? "Scanning Gmail..."
                : gmailConnected
                  ? "Sync Indian Banks (Gmail)"
                  : "Auto-Detect via Gmail"}
            </Button>
            {aaConfigured && (
              <Button variant="outline" size="sm" onClick={() => setAaOpen(true)}>
                <IndianRupee className="h-4 w-4" />
                Connect Indian Bank (AA)
              </Button>
            )}
            <Button size="sm" onClick={handleConnectPlaid} disabled={plaidLoading}>
              <Building2 className="h-4 w-4" />
              {plaidLoading ? "Connecting..." : "Connect Account (Plaid)"}
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadAccounts} />
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="No accounts connected"
          description="Connect a bank via Plaid Sandbox, add a manual account, or enable Demo Mode in Settings."
          action={
            <div className="flex gap-2">
              <Button size="sm" onClick={handleConnectPlaid}>
                Connect with Plaid
              </Button>
              <Button variant="outline" size="sm" onClick={() => setManualOpen(true)}>
                Add Manual Account
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id} className="flex flex-col justify-between">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--muted)]">
                      {acc.type === "credit" ? (
                        <CreditCard className="h-5 w-5 text-teal-600" />
                      ) : (
                        <Landmark className="h-5 w-5 text-emerald-600" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-semibold leading-tight">{acc.name}</h3>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {acc.institution?.name ?? "Financial Institution"}
                        {acc.mask ? ` ••••${acc.mask}` : ""}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={
                      acc.syncStatus === "SUCCESS"
                        ? "success"
                        : acc.syncStatus === "ERROR" || acc.syncStatus === "REAUTH_REQUIRED"
                          ? "danger"
                          : "default"
                    }
                  >
                    {acc.isDemo ? "Demo" : acc.syncStatus}
                  </Badge>
                </div>

                <div className="mt-5">
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Current Balance
                  </p>
                  <p className="mt-0.5 text-2xl font-bold tracking-tight">
                    <CurrencyDisplay amount={acc.balance} currency={acc.currency} />
                  </p>
                  {acc.availableBalance !== null && (
                    <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                      Available:{" "}
                      <CurrencyDisplay
                        amount={acc.availableBalance}
                        currency={acc.currency}
                      />
                    </p>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
                  <span>{acc.transactionCount} transactions</span>
                  <div className="flex items-center gap-1">
                    {acc.isPlaidLinked && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleSync(acc.id)}
                        disabled={syncing}
                      >
                        Sync
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDisconnectTarget(acc)}
                      aria-label={`Disconnect ${acc.name}`}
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

      {/* Add Manual Account Modal */}
      <Modal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="Add Bank / Manual Account"
        description="Add an Indian or international bank account, credit card, or cash wallet"
      >
        <form onSubmit={handleCreateManual} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mBankPreset">Indian Bank Quick-Select (Optional)</Label>
            <Select
              id="mBankPreset"
              value=""
              onChange={(e) => {
                const bankName = e.target.value;
                if (!bankName) return;
                setMInst(bankName);
                setMCurrency("INR");
                if (!mName) setMName(`${bankName} Savings`);
              }}
            >
              <option value="">Choose an Indian bank or type custom below...</option>
              {indianFips.map((fip) => (
                <option key={fip.fipId} value={fip.name}>
                  {fip.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mName">Account Name</Label>
            <Input
              id="mName"
              value={mName}
              onChange={(e) => setMName(e.target.value)}
              placeholder="e.g. HDFC Savings Account"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mInst">Institution</Label>
              <Input
                id="mInst"
                value={mInst}
                onChange={(e) => setMInst(e.target.value)}
                placeholder="e.g. HDFC Bank"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mType">Account Type</Label>
              <Select
                id="mType"
                value={mType}
                onChange={(e) => setMType(e.target.value)}
              >
                <option value="depository">Bank Account (Savings / Current)</option>
                <option value="credit">Credit Card</option>
                <option value="investment">Investment</option>
                <option value="manual">Cash / UPI Wallet</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="mCurrency">Currency</Label>
              <Select
                id="mCurrency"
                value={mCurrency}
                onChange={(e) => setMCurrency(e.target.value)}
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="CAD">CAD ($)</option>
                <option value="AUD">AUD ($)</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mBalance">Current Balance</Label>
              <Input
                id="mBalance"
                type="number"
                step="0.01"
                value={mBalance}
                onChange={(e) => setMBalance(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mMask">Last 4 Digits</Label>
              <Input
                id="mMask"
                maxLength={4}
                value={mMask}
                onChange={(e) => setMMask(e.target.value)}
                placeholder="1234"
              />
            </div>
          </div>
          {mType === "depository" && (
            <div className="space-y-1.5">
              <Label htmlFor="mSubtype">Account Subtype</Label>
              <Select
                id="mSubtype"
                value={mSubtype}
                onChange={(e) => setMSubtype(e.target.value)}
              >
                <option value="savings">Savings Account</option>
                <option value="current">Current Account</option>
                <option value="checking">Checking Account</option>
              </Select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setManualOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit">Add Account</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(disconnectTarget)}
        onClose={() => setDisconnectTarget(null)}
        onConfirm={handleDisconnect}
        title="Disconnect Account"
        message={`Disconnecting "${disconnectTarget?.name}" will remove the account and its associated transactions from your dashboard.`}
        confirmLabel="Disconnect"
      />

      {/* RBI Account Aggregator (Indian Banks) Modal */}
      <Modal
        open={aaOpen}
        onClose={() => setAaOpen(false)}
        title="Connect Indian Bank (RBI Account Aggregator)"
        description="Discover and link Indian bank accounts via RBI-licensed Account Aggregators (Setu AA / OneMoney / Finvu)."
      >
        <form onSubmit={handleConnectIndianBank} className="space-y-4">
          {!aaConfigured && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              Setu Account Aggregator credentials are not yet configured in{" "}
              <code>.env</code> (<code>SETU_CLIENT_ID</code>,{" "}
              <code>SETU_CLIENT_SECRET</code>,{" "}
              <code>SETU_PRODUCT_INSTANCE_ID</code>). Add them to activate live
              Indian bank discovery.
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="aaHandle">AA Handle / VUA</Label>
            <Input
              id="aaHandle"
              value={aaHandle}
              onChange={(e) => setAaHandle(e.target.value)}
              placeholder="e.g. 9876543210@onemoney or 9876543210@finvu"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label>Indian Banks to Discover (optional — leave blank for all)</Label>
            <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-[var(--border)] p-2.5">
              {indianFips.map((fip) => {
                const checked = selectedFips.includes(fip.fipId);
                return (
                  <label
                    key={fip.fipId}
                    className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-[var(--muted)]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFip(fip.fipId)}
                    />
                    <span className="truncate">{fip.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAaOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={aaSubmitting}>
              {aaSubmitting ? "Initiating Consent..." : "Continue to AA Consent"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

