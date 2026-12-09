import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Z]/, "Password must include at least one uppercase letter")
    .regex(/[0-9]/, "Password must include at least one number"),
  enableDemo: z.boolean().optional().default(true),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").toLowerCase(),
});

export const transactionCreateSchema = z.object({
  accountId: z.string().min(1, "Account is required"),
  merchant: z.string().trim().min(1, "Merchant or name is required").max(120),
  description: z.string().trim().max(240).optional(),
  amount: z.coerce.number().positive("Amount must be greater than zero").max(100_000_000),
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
  categoryId: z.string().optional().nullable(),
  date: z.string().min(1, "Date is required"),
  notes: z.string().trim().max(500).optional().nullable(),
  pending: z.boolean().optional().default(false),
  isRecurring: z.boolean().optional().default(false),
});

export const transactionUpdateSchema = z.object({
  merchant: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(240).optional(),
  amount: z.coerce.number().positive().max(100_000_000).optional(),
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).optional(),
  categoryId: z.string().optional().nullable(),
  accountId: z.string().min(1).optional(),
  date: z.string().optional(),
  notes: z.string().trim().max(500).optional().nullable(),
  pending: z.boolean().optional(),
  isRecurring: z.boolean().optional(),
});

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(2, "Category name is required").max(50),
  icon: z.string().trim().min(1).max(30).default("tag"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Must be a valid hex color").default("#0d9488"),
  type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]).default("EXPENSE"),
});

export const manualAccountCreateSchema = z.object({
  name: z.string().trim().min(2, "Account name is required").max(80),
  institutionName: z.string().trim().min(2).max(80).default("Manual Bank"),
  type: z.enum(["depository", "credit", "investment", "loan", "manual"]).default("depository"),
  subtype: z.string().trim().max(40).default("checking"),
  balance: z.coerce.number().min(-100_000_000).max(100_000_000),
  mask: z.string().trim().max(4).optional(),
  currency: z.string().trim().length(3).default("USD"),
});

export const budgetCreateSchema = z.object({
  name: z.string().trim().min(2, "Budget name is required").max(80),
  categoryId: z.string().min(1, "Category is required"),
  accountId: z.string().optional().nullable(),
  amount: z.coerce.number().positive("Monthly limit must be greater than 0").max(100_000_000),
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
});

export const budgetUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  amount: z.coerce.number().positive().max(100_000_000).optional(),
  accountId: z.string().optional().nullable(),
});

export const recurringCreateSchema = z.object({
  merchant: z.string().trim().min(2, "Merchant is required").max(120),
  amount: z.coerce.number().positive("Amount must be positive").max(100_000_000),
  frequency: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  nextExpectedDate: z.string().min(1, "Next expected date is required"),
  categoryId: z.string().optional().nullable(),
  accountId: z.string().optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

export const recurringUpdateSchema = z.object({
  merchant: z.string().trim().min(2).max(120).optional(),
  amount: z.coerce.number().positive().max(100_000_000).optional(),
  frequency: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]).optional(),
  nextExpectedDate: z.string().optional(),
  categoryId: z.string().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const settingsUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  currency: z.enum(["USD", "EUR", "GBP", "INR", "CAD", "AUD"]).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
});

export const aaConsentCreateSchema = z.object({
  aaHandle: z
    .string()
    .trim()
    .min(5, "Enter your mobile/AA handle (e.g. 9876543210@onemoney)")
    .max(100)
    .regex(
      /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/,
      "AA handle must be in format mobile@aa-provider (e.g. 9876543210@onemoney)"
    ),
  fipIds: z.array(z.string().trim().min(1)).optional(),
});

export const csvImportSchema = z.object({
  accountId: z.string().min(1, "Account is required"),
  rows: z
    .array(
      z.object({
        date: z.string().min(1),
        merchant: z.string().trim().min(1).max(120),
        description: z.string().trim().max(240),
        amount: z.coerce.number().positive().max(100_000_000),
        type: z.enum(["INCOME", "EXPENSE", "TRANSFER"]),
      })
    )
    .min(1, "At least one valid transaction row is required")
    .max(2000, "Maximum 2000 transactions per import"),
});

