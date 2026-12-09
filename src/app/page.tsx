import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Building2,
  Lock,
  PiggyBank,
  Repeat,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { Button, Card, CardContent } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/layout/theme-toggle";

const FEATURES = [
  {
    icon: Building2,
    title: "Plaid Bank Sync",
    description:
      "Connect checking, savings, and credit accounts securely with server-side Plaid Link and AES-256-GCM token encryption.",
  },
  {
    icon: BarChart3,
    title: "Real-Time Analytics",
    description:
      "Visualize income vs expenses, category breakdowns, spending trends, and monthly savings rates at a glance.",
  },
  {
    icon: PiggyBank,
    title: "Smart Monthly Budgets",
    description:
      "Set category limits and receive clear threshold alerts at 50%, 75%, 90%, and 100% utilization.",
  },
  {
    icon: Repeat,
    title: "Recurring Detection",
    description:
      "Automatically detect subscriptions and recurring bills with next-expected payment dates.",
  },
  {
    icon: Sparkles,
    title: "Instant Demo Mode",
    description:
      "Explore 6 months of realistic financial data, 3 sample accounts, and 130+ transactions without connecting a bank.",
  },
  {
    icon: Lock,
    title: "Privacy First",
    description:
      "Strict user-level data isolation, zero client-side secrets, Zod validation, and RFC-4180 CSV export.",
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      {/* Header */}
      <header className="border-b border-[var(--border)] bg-[var(--card)]/80 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Wallet className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">LedgerFlow</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-24">
          <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 py-1 text-xs font-medium text-[var(--muted-foreground)]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Production-ready Personal Finance & Plaid Sandbox</span>
          </div>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-5xl">
            Clarity over every dollar you earn, spend, and save.
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-base text-[var(--muted-foreground)] sm:text-lg">
            Connect your bank accounts with Plaid, track transactions with
            automatic categorization, monitor monthly budgets, and uncover
            actionable financial insights.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/register">
              <Button size="lg" className="gap-2">
                Create free account
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="lg">
                Try Demo Mode
              </Button>
            </Link>
          </div>
        </section>

        {/* Features Grid */}
        <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <Card key={feat.title} className="transition-shadow hover:shadow-sm">
                  <CardContent className="p-6">
                    <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/10 text-teal-600 dark:text-teal-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h2 className="text-base font-semibold">{feat.title}</h2>
                    <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
                      {feat.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border)] py-6 text-center text-xs text-[var(--muted-foreground)]">
        LedgerFlow Personal Finance Dashboard &mdash; Built with Next.js,
        PostgreSQL, Prisma, Auth.js &amp; Plaid.
      </footer>
    </div>
  );
}
