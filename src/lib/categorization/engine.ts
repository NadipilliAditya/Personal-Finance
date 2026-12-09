import type { TransactionType } from "@prisma/client";

export interface CategorizationRule {
  keywords: string[];
  categoryName: string;
  type?: TransactionType;
}

/**
 * Extensible interface allowing an AI categorization provider
 * to be plugged in later without modifying transaction services.
 */
export interface CategorizationProvider {
  categorize(input: {
    merchant: string;
    description: string;
    amount: number;
    type: TransactionType;
    plaidCategories?: string[];
  }): Promise<string | null>;
}

const KEYWORD_RULES: CategorizationRule[] = [
  {
    keywords: [
      "swiggy",
      "zomato",
      "ubereats",
      "doordash",
      "grubhub",
      "starbucks",
      "chipotle",
      "mcdonald",
      "whole foods",
      "trader joe",
      "kroger",
      "safeway",
      "restaurant",
      "cafe",
      "coffee",
      "bakery",
      "dining",
    ],
    categoryName: "Food & Dining",
    type: "EXPENSE",
  },
  {
    keywords: [
      "uber",
      "ola",
      "lyft",
      "shell",
      "chevron",
      "exxon",
      "bp",
      "metro",
      "transit",
      "parking",
      "gas station",
      "fuel",
    ],
    categoryName: "Transportation",
    type: "EXPENSE",
  },
  {
    keywords: [
      "amazon",
      "target",
      "walmart",
      "apple store",
      "best buy",
      "ikea",
      "nike",
      "zara",
      "uniqlo",
      "flipkart",
      "costco",
    ],
    categoryName: "Shopping",
    type: "EXPENSE",
  },
  {
    keywords: [
      "netflix",
      "spotify",
      "hulu",
      "disney+",
      "youtube premium",
      "apple music",
      "icloud",
      "adobe",
      "chatgpt",
      "openai",
      "github",
      "prime video",
      "notion",
    ],
    categoryName: "Subscriptions",
    type: "EXPENSE",
  },
  {
    keywords: [
      "cinema",
      "amc",
      "regal",
      "steam",
      "playstation",
      "xbox",
      "ticketmaster",
      "concert",
      "bowling",
    ],
    categoryName: "Entertainment",
    type: "EXPENSE",
  },
  {
    keywords: [
      "rent",
      "mortgage",
      "apartment",
      "hoa",
      "property",
      "landlord",
      "avalon",
    ],
    categoryName: "Housing",
    type: "EXPENSE",
  },
  {
    keywords: [
      "electricity",
      "electric",
      "water",
      "pg&e",
      "coned",
      "comcast",
      "xfinity",
      "verizon",
      "at&t",
      "t-mobile",
      "internet",
      "utility",
    ],
    categoryName: "Utilities",
    type: "EXPENSE",
  },
  {
    keywords: [
      "hospital",
      "clinic",
      "pharmacy",
      "cvs",
      "walgreens",
      "dental",
      "medical",
      "doctor",
      "health",
      "optometry",
    ],
    categoryName: "Healthcare",
    type: "EXPENSE",
  },
  {
    keywords: [
      "udemy",
      "coursera",
      "tuition",
      "university",
      "books",
      "kindle",
      "masterclass",
    ],
    categoryName: "Education",
    type: "EXPENSE",
  },
  {
    keywords: [
      "airline",
      "united",
      "delta",
      "american airlines",
      "airbnb",
      "marriott",
      "hilton",
      "hotel",
      "expedia",
      "booking.com",
    ],
    categoryName: "Travel",
    type: "EXPENSE",
  },
  {
    keywords: [
      "salon",
      "barber",
      "sephora",
      "gym",
      "equinox",
      "planet fitness",
      "spa",
      "peloton",
    ],
    categoryName: "Personal Care",
    type: "EXPENSE",
  },
  {
    keywords: [
      "payroll",
      "salary",
      "direct deposit",
      "gusto",
      "adp",
      "paycheck",
      "freelance",
      "stripe payout",
      "dividend",
      "interest",
    ],
    categoryName: "Salary & Income",
    type: "INCOME",
  },
];

const PLAID_CATEGORY_MAP: Record<string, string> = {
  FOOD_AND_DRINK: "Food & Dining",
  GENERAL_MERCHANDISE: "Shopping",
  TRANSPORTATION: "Transportation",
  RENT_AND_UTILITIES: "Utilities",
  HOME_IMPROVEMENT: "Housing",
  MEDICAL: "Healthcare",
  ENTERTAINMENT: "Entertainment",
  TRAVEL: "Travel",
  PERSONAL_CARE: "Personal Care",
  INCOME: "Salary & Income",
  TRANSFER_IN: "Transfer",
  TRANSFER_OUT: "Transfer",
};

export function normalizeMerchantName(merchant: string): string {
  return merchant
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchRuleBasedCategory(
  merchant: string,
  description: string,
  type: TransactionType
): string | null {
  if (type === "TRANSFER") return "Transfer";

  const haystack = `${merchant} ${description}`.toLowerCase();
  for (const rule of KEYWORD_RULES) {
    if (rule.type && rule.type !== type) continue;
    if (rule.keywords.some((kw) => haystack.includes(kw))) {
      return rule.categoryName;
    }
  }

  return null;
}

export function mapPlaidCategory(plaidCategories?: string[]): string | null {
  if (!plaidCategories || plaidCategories.length === 0) return null;
  for (const raw of plaidCategories) {
    const normalized = raw.toUpperCase().replace(/\s+/g, "_");
    if (PLAID_CATEGORY_MAP[normalized]) {
      return PLAID_CATEGORY_MAP[normalized];
    }
  }
  return null;
}

export class RuleBasedCategorizationProvider implements CategorizationProvider {
  async categorize(input: {
    merchant: string;
    description: string;
    amount: number;
    type: TransactionType;
    plaidCategories?: string[];
  }): Promise<string | null> {
    return (
      matchRuleBasedCategory(input.merchant, input.description, input.type) ??
      mapPlaidCategory(input.plaidCategories)
    );
  }
}

export const defaultCategorizationProvider = new RuleBasedCategorizationProvider();

