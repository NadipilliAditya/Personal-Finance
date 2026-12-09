"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { ShieldCheck, Sparkles, User } from "lucide-react";
import { PageHeader } from "@/components/layout/dashboard-shell";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Select,
} from "@/components/ui/primitives";
import { LoadingSkeleton } from "@/components/shared/common";

export default function SettingsPage() {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [togglingDemo, setTogglingDemo] = React.useState(false);

  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [currency, setCurrency] = React.useState("USD");
  const [themePref, setThemePref] = React.useState("system");
  const [timezone, setTimezone] = React.useState("UTC");
  const [demoMode, setDemoMode] = React.useState(false);

  const loadSettings = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (res.ok && json.success) {
        setName(json.data.user?.name ?? "");
        setEmail(json.data.user?.email ?? "");
        setCurrency(json.data.preferences?.currency ?? "USD");
        setThemePref(json.data.preferences?.theme ?? "system");
        setTimezone(json.data.preferences?.timezone ?? "UTC");
        setDemoMode(Boolean(json.data.preferences?.demoMode));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) void loadSettings();
    });
    return () => {
      cancelled = true;
    };
  }, [loadSettings]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          currency,
          theme: themePref,
          timezone,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setTheme(themePref);
        toast.success("Settings saved");
        router.refresh();
      } else {
        toast.error(json?.error?.message || "Failed to save settings");
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDemo() {
    setTogglingDemo(true);
    try {
      const next = !demoMode;
      const res = await fetch("/api/demo/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setDemoMode(next);
        toast.success(json.message);
        router.refresh();
      } else {
        toast.error("Failed to toggle Demo Mode");
      }
    } finally {
      setTogglingDemo(false);
    }
  }

  if (loading) {
    return <LoadingSkeleton rows={3} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, display currency, theme, and Demo Mode"
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-teal-600" />
              <CardTitle>Profile &amp; Preferences</CardTitle>
            </div>
            <CardDescription>
              Customize your personal details and regional formatting
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sName">Full Name</Label>
                <Input
                  id="sName"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sEmail">Email Address</Label>
                <Input id="sEmail" value={email} disabled />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sCurrency">Currency</Label>
                  <Select
                    id="sCurrency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                  >
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="INR">INR (₹)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="AUD">AUD ($)</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sTheme">Theme</Label>
                  <Select
                    id="sTheme"
                    value={themePref}
                    onChange={(e) => setThemePref(e.target.value)}
                  >
                    <option value="system">System</option>
                    <option value="light">Light</option>
                    <option value="dark">Dark</option>
                  </Select>
                </div>
              </div>
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Preferences"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-teal-600" />
                  <CardTitle>Demo Mode</CardTitle>
                </div>
                <Badge variant={demoMode ? "info" : "default"}>
                  {demoMode ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <CardDescription>
                Populate 3 sample bank accounts, 130+ transactions across 6
                months, budgets, and recurring bills without connecting a real
                bank.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant={demoMode ? "outline" : "default"}
                onClick={handleToggleDemo}
                disabled={togglingDemo}
              >
                {togglingDemo
                  ? "Updating..."
                  : demoMode
                    ? "Disable & Clear Demo Data"
                    : "Enable Demo Mode"}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <CardTitle>Security &amp; Integrations</CardTitle>
              </div>
              <CardDescription>
                Plaid access tokens are encrypted server-side with AES-256-GCM.
                Configure PLAID_CLIENT_ID and PLAID_SECRET in your environment
                to link live Sandbox institutions.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </div>
  );
}

