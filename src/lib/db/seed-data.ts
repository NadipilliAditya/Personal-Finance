import bcrypt from "bcryptjs";
import { subDays, subMonths, setDate } from "date-fns";
import { prisma } from "./prisma";
import type { RecurringFrequency, TransactionType } from "@prisma/client";

export const DEFAULT_CATEGORIES: Array<{
  name: string;
  icon: string;
  color: string;
  type: TransactionType;
}> = [
  { name: "Food & Dining", icon: "utensils", color: "#f97316", type: "EXPENSE" },
  { name: "Shopping", icon: "shopping-bag", color: "#ec4899", type: "EXPENSE" },
  { name: "Transportation", icon: "car", color: "#3b82f6", type: "EXPENSE" },
  { name: "Housing", icon: "home", color: "#8b5cf6", type: "EXPENSE" },
  { name: "Utilities", icon: "zap", color: "#eab308", type: "EXPENSE" },
  { name: "Healthcare", icon: "heart-pulse", color: "#ef4444", type: "EXPENSE" },
  { name: "Entertainment", icon: "film", color: "#a855f7", type: "EXPENSE" },
  { name: "Education", icon: "graduation-cap", color: "#06b6d4", type: "EXPENSE" },
  { name: "Travel", icon: "plane", color: "#14b8a6", type: "EXPENSE" },
  { name: "Subscriptions", icon: "repeat", color: "#6366f1", type: "EXPENSE" },
  { name: "Personal Care", icon: "sparkles", color: "#f43f5e", type: "EXPENSE" },
  { name: "Other", icon: "tag", color: "#64748b", type: "EXPENSE" },
  { name: "Salary & Income", icon: "wallet", color: "#10b981", type: "INCOME" },
  { name: "Transfer", icon: "arrow-left-right", color: "#0ea5e9", type: "TRANSFER" },
];

export async function ensureDefaultCategories() {
  const existing = await prisma.category.findMany({
    where: { userId: null, isDefault: true },
  });
  const existingNames = new Set(existing.map((c) => `${c.name}:${c.type}`));

  for (const cat of DEFAULT_CATEGORIES) {
    if (!existingNames.has(`${cat.name}:${cat.type}`)) {
      await prisma.category.create({
        data: {
          userId: null,
          name: cat.name,
          icon: cat.icon,
          color: cat.color,
          type: cat.type,
          isDefault: true,
        },
      });
    }
  }

  return prisma.category.findMany({
    where: { userId: null, isDefault: true },
  });
}

export async function seedDemoDataForUser(userId: string) {
  const categories = await ensureDefaultCategories();
  const catByName = new Map(categories.map((c) => [c.name, c.id]));

  // Avoid duplicate demo seeding if user already has demo accounts
  const existingDemoAccounts = await prisma.connectedAccount.count({
    where: { userId, isDemo: true },
  });
  if (existingDemoAccounts > 0) {
    return;
  }

  const chaseInst = await prisma.financialInstitution.upsert({
    where: { institutionId: "demo_chase" },
    update: {},
    create: { institutionId: "demo_chase", name: "Chase Bank" },
  });
  const allyInst = await prisma.financialInstitution.upsert({
    where: { institutionId: "demo_ally" },
    update: {},
    create: { institutionId: "demo_ally", name: "Ally Bank" },
  });
  const amexInst = await prisma.financialInstitution.upsert({
    where: { institutionId: "demo_amex" },
    update: {},
    create: { institutionId: "demo_amex", name: "American Express" },
  });

  const checking = await prisma.connectedAccount.create({
    data: {
      userId,
      institutionId: chaseInst.id,
      accountId: `demo_chk_${userId.slice(-6)}`,
      name: "Chase Total Checking",
      officialName: "Chase Total Checking®",
      mask: "4821",
      type: "depository",
      subtype: "checking",
      currency: "USD",
      balance: 8420.5,
      availableBalance: 8190.25,
      isActive: true,
      isDemo: true,
      syncStatus: "SUCCESS",
      lastSyncedAt: new Date(),
    },
  });

  const savings = await prisma.connectedAccount.create({
    data: {
      userId,
      institutionId: allyInst.id,
      accountId: `demo_sav_${userId.slice(-6)}`,
      name: "Ally High-Yield Savings",
      officialName: "Ally Online Savings",
      mask: "9034",
      type: "depository",
      subtype: "savings",
      currency: "USD",
      balance: 26450.0,
      availableBalance: 26450.0,
      isActive: true,
      isDemo: true,
      syncStatus: "SUCCESS",
      lastSyncedAt: new Date(),
    },
  });

  const creditCard = await prisma.connectedAccount.create({
    data: {
      userId,
      institutionId: amexInst.id,
      accountId: `demo_cc_${userId.slice(-6)}`,
      name: "Amex Gold Card",
      officialName: "American Express® Gold Card",
      mask: "1008",
      type: "credit",
      subtype: "credit card",
      currency: "USD",
      balance: -1245.8,
      availableBalance: 13754.2,
      isActive: true,
      isDemo: true,
      syncStatus: "SUCCESS",
      lastSyncedAt: new Date(),
    },
  });

  const now = new Date();
  const txRows: Array<{
    userId: string;
    accountId: string;
    merchant: string;
    description: string;
    amount: number;
    currency: string;
    date: Date;
    categoryId: string | undefined;
    type: TransactionType;
    pending: boolean;
    source: "DEMO";
    isRecurring: boolean;
    isDemo: boolean;
  }> = [];

  // Generate 6 months of realistic financial history (approx 135+ transactions)
  for (let m = 0; m < 6; m++) {
    const monthBase = subMonths(now, m);
    const clampDay = (day: number) => {
      const candidate = setDate(monthBase, day);
      return candidate > now ? subDays(now, 1) : candidate;
    };

    // Bi-weekly salary
    txRows.push(
      {
        userId,
        accountId: checking.id,
        merchant: "Acme Corp Payroll",
        description: "Direct Deposit - Payroll",
        amount: 3450,
        currency: "USD",
        date: clampDay(1),
        categoryId: catByName.get("Salary & Income"),
        type: "INCOME",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      },
      {
        userId,
        accountId: checking.id,
        merchant: "Acme Corp Payroll",
        description: "Direct Deposit - Payroll",
        amount: 3450,
        currency: "USD",
        date: clampDay(15),
        categoryId: catByName.get("Salary & Income"),
        type: "INCOME",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      }
    );

    // Occasional freelance income
    if (m % 2 === 0) {
      txRows.push({
        userId,
        accountId: checking.id,
        merchant: "Stripe Payout",
        description: "Design Consulting Retainer",
        amount: 850,
        currency: "USD",
        date: clampDay(20),
        categoryId: catByName.get("Salary & Income"),
        type: "INCOME",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      });
    }

    // Monthly Housing & Utilities
    txRows.push(
      {
        userId,
        accountId: checking.id,
        merchant: "Avalon Bay Apartments",
        description: "Monthly Rent Payment",
        amount: 1950,
        currency: "USD",
        date: clampDay(2),
        categoryId: catByName.get("Housing"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      },
      {
        userId,
        accountId: checking.id,
        merchant: "ConEd Electric",
        description: "Monthly Electricity Bill",
        amount: 112 + (m % 3) * 14,
        currency: "USD",
        date: clampDay(8),
        categoryId: catByName.get("Utilities"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      },
      {
        userId,
        accountId: checking.id,
        merchant: "Xfinity Fiber",
        description: "Gigabit Internet Service",
        amount: 79.99,
        currency: "USD",
        date: clampDay(10),
        categoryId: catByName.get("Utilities"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      }
    );

    // Subscriptions
    txRows.push(
      {
        userId,
        accountId: creditCard.id,
        merchant: "Netflix",
        description: "Netflix Standard Plan",
        amount: 15.49,
        currency: "USD",
        date: clampDay(5),
        categoryId: catByName.get("Subscriptions"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "Spotify",
        description: "Spotify Duo",
        amount: 14.99,
        currency: "USD",
        date: clampDay(12),
        categoryId: catByName.get("Subscriptions"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "Equinox Fitness",
        description: "Monthly Gym Membership",
        amount: 125.0,
        currency: "USD",
        date: clampDay(14),
        categoryId: catByName.get("Personal Care"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: true,
        isDemo: true,
      }
    );

    // Groceries & Dining
    const diningItems = [
      { merchant: "Whole Foods Market", desc: "Weekly Groceries", amount: 138.4, day: 4 },
      { merchant: "Trader Joe's", desc: "Groceries & Produce", amount: 86.2, day: 11 },
      { merchant: "Whole Foods Market", desc: "Groceries", amount: 124.75, day: 18 },
      { merchant: "Starbucks", desc: "Morning Coffee & Pastry", amount: 11.85, day: 6 },
      { merchant: "Chipotle", desc: "Lunch Bowl", amount: 16.4, day: 9 },
      { merchant: "Sweetgreen", desc: "Harvest Salad", amount: 18.95, day: 16 },
      { merchant: "Osteria Mozza", desc: "Weekend Dinner", amount: 94.5, day: 22 },
      { merchant: "Starbucks", desc: "Iced Matcha Latte", amount: 7.25, day: 25 },
    ];
    for (const item of diningItems) {
      txRows.push({
        userId,
        accountId: creditCard.id,
        merchant: item.merchant,
        description: item.desc,
        amount: Number((item.amount + (m % 3) * 4.5).toFixed(2)),
        currency: "USD",
        date: clampDay(item.day),
        categoryId: catByName.get("Food & Dining"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      });
    }

    // Transportation
    txRows.push(
      {
        userId,
        accountId: creditCard.id,
        merchant: "Uber",
        description: "City Ride",
        amount: 24.6 + m * 2,
        currency: "USD",
        date: clampDay(7),
        categoryId: catByName.get("Transportation"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "Shell Station",
        description: "Fuel Fill-up",
        amount: 52.3,
        currency: "USD",
        date: clampDay(17),
        categoryId: catByName.get("Transportation"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "Lyft",
        description: "Airport Ride",
        amount: 41.2,
        currency: "USD",
        date: clampDay(24),
        categoryId: catByName.get("Transportation"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      }
    );

    // Shopping & Entertainment & Healthcare
    txRows.push(
      {
        userId,
        accountId: creditCard.id,
        merchant: "Amazon",
        description: "Household & Electronics",
        amount: 118.9 + (m === 0 ? 95 : 0),
        currency: "USD",
        date: clampDay(13),
        categoryId: catByName.get("Shopping"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "Target",
        description: "Home Essentials",
        amount: 64.5,
        currency: "USD",
        date: clampDay(21),
        categoryId: catByName.get("Shopping"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: creditCard.id,
        merchant: "AMC Theatres",
        description: "Movie Tickets & Snacks",
        amount: 42.0,
        currency: "USD",
        date: clampDay(19),
        categoryId: catByName.get("Entertainment"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: checking.id,
        merchant: "CVS Pharmacy",
        description: "Prescriptions & Wellness",
        amount: 34.8,
        currency: "USD",
        date: clampDay(23),
        categoryId: catByName.get("Healthcare"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      },
      {
        userId,
        accountId: savings.id,
        merchant: "Ally Savings Transfer",
        description: "Automated Monthly Savings",
        amount: 750,
        currency: "USD",
        date: clampDay(3),
        categoryId: catByName.get("Transfer"),
        type: "TRANSFER",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      }
    );

    if (m === 1 || m === 4) {
      txRows.push({
        userId,
        accountId: creditCard.id,
        merchant: "Delta Air Lines",
        description: "Weekend Flight Booking",
        amount: 328.0,
        currency: "USD",
        date: clampDay(26),
        categoryId: catByName.get("Travel"),
        type: "EXPENSE",
        pending: false,
        source: "DEMO",
        isRecurring: false,
        isDemo: true,
      });
    }
  }

  await prisma.transaction.createMany({
    data: txRows,
  });

  // Seed current month budgets
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const budgetSeed = [
    { name: "Food & Dining", cat: "Food & Dining", amount: 650 },
    { name: "Shopping", cat: "Shopping", amount: 250 },
    { name: "Transportation", cat: "Transportation", amount: 180 },
    { name: "Utilities", cat: "Utilities", amount: 220 },
    { name: "Entertainment", cat: "Entertainment", amount: 100 },
    { name: "Subscriptions", cat: "Subscriptions", amount: 60 },
  ];

  for (const b of budgetSeed) {
    const categoryId = catByName.get(b.cat);
    if (!categoryId) continue;
    const existingBudget = await prisma.budget.findFirst({
      where: {
        userId,
        categoryId,
        month: currentMonth,
        year: currentYear,
        accountId: null,
      },
    });
    if (!existingBudget) {
      await prisma.budget.create({
        data: {
          userId,
          name: b.name,
          categoryId,
          amount: b.amount,
          month: currentMonth,
          year: currentYear,
          isDemo: true,
        },
      });
    }
  }

  // Seed recurring items
  const recurringSeed: Array<{
    merchant: string;
    amount: number;
    frequency: RecurringFrequency;
    cat: string;
    accountId: string;
    daysAhead: number;
  }> = [
    {
      merchant: "Avalon Bay Apartments",
      amount: 1950,
      frequency: "MONTHLY",
      cat: "Housing",
      accountId: checking.id,
      daysAhead: 4,
    },
    {
      merchant: "ConEd Electric",
      amount: 118,
      frequency: "MONTHLY",
      cat: "Utilities",
      accountId: checking.id,
      daysAhead: 9,
    },
    {
      merchant: "Xfinity Fiber",
      amount: 79.99,
      frequency: "MONTHLY",
      cat: "Utilities",
      accountId: checking.id,
      daysAhead: 11,
    },
    {
      merchant: "Netflix",
      amount: 15.49,
      frequency: "MONTHLY",
      cat: "Subscriptions",
      accountId: creditCard.id,
      daysAhead: 6,
    },
    {
      merchant: "Spotify",
      amount: 14.99,
      frequency: "MONTHLY",
      cat: "Subscriptions",
      accountId: creditCard.id,
      daysAhead: 13,
    },
    {
      merchant: "Equinox Fitness",
      amount: 125.0,
      frequency: "MONTHLY",
      cat: "Personal Care",
      accountId: creditCard.id,
      daysAhead: 15,
    },
  ];

  for (const r of recurringSeed) {
    const nextDate = new Date(now.getTime() + r.daysAhead * 86_400_000);
    await prisma.recurringTransaction.create({
      data: {
        userId,
        accountId: r.accountId,
        categoryId: catByName.get(r.cat) ?? null,
        merchant: r.merchant,
        amount: r.amount,
        frequency: r.frequency,
        nextExpectedDate: nextDate,
        lastPaidDate: subDays(nextDate, 30),
        isActive: true,
        isManual: false,
        isDemo: true,
      },
    });
  }

  await prisma.userPreferences.upsert({
    where: { userId },
    update: { demoMode: true },
    create: { userId, demoMode: true, currency: "USD", theme: "system" },
  });
}

export async function clearDemoDataForUser(userId: string) {
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { userId, isDemo: true } }),
    prisma.budget.deleteMany({ where: { userId, isDemo: true } }),
    prisma.recurringTransaction.deleteMany({ where: { userId, isDemo: true } }),
    prisma.connectedAccount.deleteMany({ where: { userId, isDemo: true } }),
    prisma.userPreferences.upsert({
      where: { userId },
      update: { demoMode: false },
      create: { userId, demoMode: false },
    }),
  ]);
}

export async function ensureDemoAccountUser() {
  const email = "demo@ledgerflow.app";
  let user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const passwordHash = await bcrypt.hash("DemoPass123!", 12);
    user = await prisma.user.create({
      data: {
        name: "Alex Morgan",
        email,
        passwordHash,
        preferences: {
          create: {
            currency: "USD",
            theme: "system",
            timezone: "America/New_York",
            demoMode: true,
          },
        },
      },
    });
  }
  await seedDemoDataForUser(user.id);
  return user;
}
