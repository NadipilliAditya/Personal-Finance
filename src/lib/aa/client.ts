import type { TransactionType } from "@prisma/client";

export interface IndianBankFip {
  fipId: string;
  name: string;
  code: string;
  fiTypes: string[];
}

/**
 * Built-in catalog of major RBI Account Aggregator FIPs (Financial Information Providers).
 * Used for bank selection and fallback when Setu FIP discovery is not yet configured.
 */
export const INDIAN_BANKS: IndianBankFip[] = [
  { fipId: "SBI-FIP", name: "State Bank of India (SBI)", code: "SBI", fiTypes: ["DEPOSIT"] },
  { fipId: "HDFC-FIP", name: "HDFC Bank", code: "HDFC", fiTypes: ["DEPOSIT"] },
  { fipId: "ICICI-FIP", name: "ICICI Bank", code: "ICICI", fiTypes: ["DEPOSIT"] },
  { fipId: "AXIS001", name: "Axis Bank", code: "AXIS", fiTypes: ["DEPOSIT"] },
  { fipId: "KOTAK-FIP", name: "Kotak Mahindra Bank", code: "KOTAK", fiTypes: ["DEPOSIT"] },
  { fipId: "PNB-FIP", name: "Punjab National Bank", code: "PNB", fiTypes: ["DEPOSIT"] },
  { fipId: "BOB-FIP", name: "Bank of Baroda", code: "BOB", fiTypes: ["DEPOSIT"] },
  { fipId: "CANARA-FIP", name: "Canara Bank", code: "CANARA", fiTypes: ["DEPOSIT"] },
  { fipId: "IDFCFIRSTB-FIP", name: "IDFC FIRST Bank", code: "IDFC", fiTypes: ["DEPOSIT"] },
  { fipId: "INDUSIND-FIP", name: "IndusInd Bank", code: "INDUSIND", fiTypes: ["DEPOSIT"] },
  { fipId: "YESB-FIP", name: "Yes Bank", code: "YES", fiTypes: ["DEPOSIT"] },
  { fipId: "FEDERAL-FIP", name: "Federal Bank", code: "FEDERAL", fiTypes: ["DEPOSIT"] },
];

export function isAaConfigured(): boolean {
  return Boolean(
    process.env.SETU_CLIENT_ID &&
      process.env.SETU_CLIENT_SECRET &&
      process.env.SETU_PRODUCT_INSTANCE_ID
  );
}

function getSetuBaseUrl(): string {
  return (process.env.SETU_BASE_URL || "https://fiu-uat.setu.co").replace(/\/+$/, "");
}

function getSetuHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-client-id": process.env.SETU_CLIENT_ID || "",
    "x-client-secret": process.env.SETU_CLIENT_SECRET || "",
    "x-product-instance-id": process.env.SETU_PRODUCT_INSTANCE_ID || "",
  };
}

async function setuRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getSetuBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...getSetuHeaders(),
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    const msg =
      (typeof data.errorMsg === "string" && data.errorMsg) ||
      (typeof data.message === "string" && data.message) ||
      `Setu AA API error (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export interface SetuConsentResponse {
  id: string;
  url: string;
  status: string;
}

export interface SetuConsentDetail {
  id: string;
  status: "PENDING" | "ACTIVE" | "REJECTED" | "REVOKED" | "EXPIRED" | string;
  vua?: string;
}

export interface SetuFiTransaction {
  txnId?: string;
  type: "CREDIT" | "DEBIT" | string;
  mode?: string;
  amount: string | number;
  currentBalance?: string | number;
  transactionTimestamp?: string;
  valueDate?: string;
  narration?: string;
  reference?: string;
}

export interface SetuFiAccountPayload {
  fipId?: string;
  fipName?: string;
  maskedAccNumber?: string;
  linkRefNumber?: string;
  accType?: string;
  data?: {
    account?: {
      maskedAccNumber?: string;
      linkedAccRef?: string;
      type?: string;
      summary?: {
        currentBalance?: string | number;
        currency?: string;
        type?: string;
        branch?: string;
        ifscCode?: string;
      };
      transactions?: {
        transaction?: SetuFiTransaction[];
      };
    };
  };
}

export interface SetuSessionResponse {
  id: string;
  status: string;
  payload?: SetuFiAccountPayload[];
}

export async function fetchSetuFips(): Promise<IndianBankFip[]> {
  if (!isAaConfigured()) {
    return INDIAN_BANKS;
  }

  try {
    const data = await setuRequest<{ fips?: Array<{ id: string; name: string; code?: string; fiTypes?: string[] }> }>(
      "/v2/fips",
      { method: "GET" }
    );
    if (!Array.isArray(data.fips) || data.fips.length === 0) {
      return INDIAN_BANKS;
    }
    return data.fips.map((f) => ({
      fipId: f.id,
      name: f.name,
      code: f.code ?? f.id,
      fiTypes: f.fiTypes ?? ["DEPOSIT"],
    }));
  } catch {
    return INDIAN_BANKS;
  }
}

export async function createSetuConsent(input: {
  aaHandle: string;
  redirectUrl: string;
  fipIds?: string[];
  monthsBack?: number;
}): Promise<SetuConsentResponse> {
  const now = new Date();
  const from = new Date(now);
  from.setMonth(from.getMonth() - (input.monthsBack ?? 6));

  const consentExpiry = new Date(now);
  consentExpiry.setFullYear(consentExpiry.getFullYear() + 1);

  const body = {
    vua: input.aaHandle,
    redirectUrl: input.redirectUrl,
    consentDuration: {
      unit: "YEAR",
      value: 1,
    },
    dataRange: {
      from: from.toISOString(),
      to: now.toISOString(),
    },
    fetchType: "PERIODIC",
    frequency: {
      unit: "DAY",
      value: 1,
    },
    fiTypes: ["DEPOSIT"],
    ...(input.fipIds && input.fipIds.length > 0
      ? { context: [{ key: "fipIds", value: input.fipIds.join(",") }] }
      : {}),
  };

  return setuRequest<SetuConsentResponse>("/v2/consents", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getSetuConsentStatus(
  consentId: string
): Promise<SetuConsentDetail> {
  return setuRequest<SetuConsentDetail>(`/v2/consents/${encodeURIComponent(consentId)}`, {
    method: "GET",
  });
}

export async function createSetuDataSession(
  consentId: string,
  monthsBack = 6
): Promise<{ id: string; status: string }> {
  const to = new Date();
  const from = new Date(to);
  from.setMonth(from.getMonth() - monthsBack);

  return setuRequest<{ id: string; status: string }>("/v2/sessions", {
    method: "POST",
    body: JSON.stringify({
      consentId,
      dataRange: {
        from: from.toISOString(),
        to: to.toISOString(),
      },
      format: "json",
    }),
  });
}

export async function getSetuSessionData(
  sessionId: string
): Promise<SetuSessionResponse> {
  return setuRequest<SetuSessionResponse>(
    `/v2/sessions/${encodeURIComponent(sessionId)}`,
    { method: "GET" }
  );
}

/**
 * Extracts a clean merchant name from Indian bank narrations (UPI, NEFT, IMPS, POS).
 * Examples:
 * - "UPI/DR/412345/SWIGGY/UTIB/..." -> "SWIGGY"
 * - "UPI-ZOMATO-PAYTM@OKICICI-1234" -> "ZOMATO"
 * - "POS 4321 AMAZON PAY INDIA" -> "AMAZON PAY INDIA"
 */
export function extractIndianMerchant(narration?: string): string {
  if (!narration) return "Bank Transaction";
  const cleaned = narration.trim();

  if (/^UPI[\/\-]/i.test(cleaned)) {
    const parts = cleaned.split(/[\/\-]/).map((p) => p.trim()).filter(Boolean);
    const candidate = parts.find(
      (p) =>
        !/^(UPI|DR|CR|P2M|P2A|PAY|REF|OK\w+)$/i.test(p) &&
        !/^\d{4,}$/.test(p) &&
        !p.includes("@")
    );
    if (candidate) return candidate.slice(0, 80);
  }

  if (/^(NEFT|IMPS|RTGS)[\/\-]/i.test(cleaned)) {
    const parts = cleaned.split(/[\/\-]/).map((p) => p.trim()).filter(Boolean);
    const candidate = parts.find(
      (p) => !/^(NEFT|IMPS|RTGS|IN|OUT|DR|CR)$/i.test(p) && !/^[A-Z]{4}0\w+$/.test(p)
    );
    if (candidate) return candidate.slice(0, 80);
  }

  return cleaned.slice(0, 80);
}

export function normalizeAaTransaction(tx: SetuFiTransaction): {
  aaTransactionId: string;
  merchant: string;
  description: string;
  amount: number;
  type: TransactionType;
  date: Date;
  currency: string;
} {
  const isCredit = String(tx.type).toUpperCase() === "CREDIT";
  const narration = tx.narration || tx.mode || "Bank Transaction";
  const rawDate = tx.transactionTimestamp || tx.valueDate || new Date().toISOString();
  const amount = Math.abs(Number(tx.amount || 0));
  const aaTransactionId =
    tx.txnId ||
    tx.reference ||
    `${rawDate}_${amount}_${narration.slice(0, 24).replace(/\s+/g, "_")}`;

  return {
    aaTransactionId,
    merchant: extractIndianMerchant(narration),
    description: narration,
    amount,
    type: isCredit ? "INCOME" : "EXPENSE",
    date: new Date(rawDate),
    currency: "INR",
  };
}
