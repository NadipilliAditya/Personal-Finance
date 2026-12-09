import { describe, expect, it } from "vitest";
import {
  extractIndianMerchant,
  INDIAN_BANKS,
  normalizeAaTransaction,
} from "@/lib/aa/client";

describe("RBI Account Aggregator utilities", () => {
  it("extracts merchant names from Indian UPI and NEFT narrations", () => {
    expect(extractIndianMerchant("UPI/DR/41234567/SWIGGY/UTIB/swiggy@okaxis")).toBe(
      "SWIGGY"
    );
    expect(extractIndianMerchant("UPI-ZOMATO-PAYTM@OKICICI-998877")).toBe(
      "ZOMATO"
    );
    expect(extractIndianMerchant("NEFT/IN/HDFC0001234/ACME INDIA PVT LTD")).toBe(
      "ACME INDIA PVT LTD"
    );
  });

  it("normalizes Setu AA deposit transactions into INR records", () => {
    const debitTx = normalizeAaTransaction({
      txnId: "TXN-101",
      type: "DEBIT",
      amount: "450.50",
      transactionTimestamp: "2026-12-01T10:15:00Z",
      narration: "UPI/DR/123456/STARBUCKS/HDFC",
    });

    expect(debitTx.aaTransactionId).toBe("TXN-101");
    expect(debitTx.type).toBe("EXPENSE");
    expect(debitTx.amount).toBe(450.5);
    expect(debitTx.currency).toBe("INR");
    expect(debitTx.merchant).toBe("STARBUCKS");

    const creditTx = normalizeAaTransaction({
      txnId: "TXN-102",
      type: "CREDIT",
      amount: 85000,
      valueDate: "2026-12-01",
      narration: "NEFT/IN/ICIC000001/MONTHLY SALARY",
    });

    expect(creditTx.type).toBe("INCOME");
    expect(creditTx.amount).toBe(85000);
    expect(creditTx.currency).toBe("INR");
  });

  it("includes major Indian FIP banks in catalog", () => {
    const names = INDIAN_BANKS.map((b) => b.code);
    expect(names).toContain("SBI");
    expect(names).toContain("HDFC");
    expect(names).toContain("ICICI");
    expect(names).toContain("AXIS");
  });
});
