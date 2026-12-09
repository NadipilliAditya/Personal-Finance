import { extractIndianMerchant } from "@/lib/aa/client";
import type { TransactionType } from "@prisma/client";

export interface ParsedBankAlert {
  externalId: string;
  bankName: string;
  accountMask: string | null;
  merchant: string;
  description: string;
  amount: number;
  type: TransactionType;
  date: Date;
  currency: "INR";
}

const BANK_MATCHERS: Array<{ pattern: RegExp; name: string }> = [
  { pattern: /hdfc/i, name: "HDFC Bank" },
  { pattern: /\bsbi\b|state bank/i, name: "State Bank of India (SBI)" },
  { pattern: /icici/i, name: "ICICI Bank" },
  { pattern: /axis/i, name: "Axis Bank" },
  { pattern: /kotak/i, name: "Kotak Mahindra Bank" },
  { pattern: /idfc/i, name: "IDFC FIRST Bank" },
  { pattern: /indusind/i, name: "IndusInd Bank" },
  { pattern: /\bpnb\b|punjab national/i, name: "Punjab National Bank" },
  { pattern: /bank of baroda|\bbob\b/i, name: "Bank of Baroda" },
  { pattern: /canara/i, name: "Canara Bank" },
  { pattern: /yes\s*bank/i, name: "Yes Bank" },
  { pattern: /federal/i, name: "Federal Bank" },
  { pattern: /google pay|\bgpay\b/i, name: "Google Pay UPI" },
  { pattern: /phonepe/i, name: "PhonePe UPI" },
  { pattern: /paytm/i, name: "Paytm" },
];

function detectBankName(from: string, subject: string, body: string): string {
  const combined = `${from} ${subject} ${body}`;
  for (const matcher of BANK_MATCHERS) {
    if (matcher.pattern.test(combined)) {
      return matcher.name;
    }
  }
  return "Indian Bank";
}

export function parseIndianBankAlertEmail(input: {
  messageId: string;
  from: string;
  subject: string;
  body: string;
  internalDate?: string | number;
}): ParsedBankAlert | null {
  const text = `${input.subject}\n${input.body}`.replace(/\s+/g, " ").trim();

  // Ignore OTPs or promotional emails without transaction verbs
  if (/\botp\b|one time password|verification code/i.test(text) && !/debited|credited/i.test(text)) {
    return null;
  }

  const isDebit =
    /\b(debited|spent|withdrawn|paid|sent|deducted|purchase|debited by)\b/i.test(
      text
    );
  const isCredit =
    /\b(credited|received|deposited|refund|cashback)\b/i.test(text);

  if (!isDebit && !isCredit) {
    return null;
  }

  // Extract INR amount: "Rs. 1,250.00", "INR 480", "₹999.50", "Rs 2500"
  const amtMatch = text.match(
    /(?:Rs\.?|INR|₹)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
  );
  if (!amtMatch) return null;

  const amount = Number(amtMatch[1].replace(/,/g, ""));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const type: TransactionType = isCredit && !isDebit ? "INCOME" : "EXPENSE";

  // Extract last 4 digits of account or card
  const maskMatch = text.match(
    /(?:a\/c|account|acct|card)[^0-9]{0,16}(?:x+|\*+|\.{2,}|ending\s*(?:with|in)?\s*)?(\d{4})\b/i
  );
  const accountMask = maskMatch ? maskMatch[1] : null;

  // Extract merchant / UPI VPA
  let merchant = "";
  const toMatch = text.match(
    /(?:\bto\b|\bat\b|\btowards\b|\bVPA\b|\bInfo:\s*)\s*([A-Za-z0-9@._&\-\s]{2,45}?)(?:\s+on\b|\s+via\b|\s+Ref\b|\s+UPI\b|\.|,|$)/i
  );
  if (toMatch?.[1]) {
    merchant = extractIndianMerchant(toMatch[1].trim());
  }
  if (!merchant || /^(account|bank|your)$/i.test(merchant)) {
    merchant = extractIndianMerchant(input.subject);
  }

  const bankName = detectBankName(input.from, input.subject, input.body);
  const date = input.internalDate
    ? new Date(Number(input.internalDate))
    : new Date();

  return {
    externalId: `gmail_${input.messageId}`,
    bankName,
    accountMask,
    merchant: merchant || bankName,
    description: `${input.subject}`.slice(0, 220),
    amount: Number(amount.toFixed(2)),
    type,
    date: Number.isNaN(date.getTime()) ? new Date() : date,
    currency: "INR",
  };
}
