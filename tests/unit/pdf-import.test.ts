import { describe, expect, it } from "vitest";
import { parseStatementPdfLines } from "@/lib/import/pdf-statement";

describe("Indian Bank PDF Statement Parser", () => {
  it("parses Indian bank PDF lines with balance deltas and wrapped narrations", () => {
    const lines = [
      "HDFC Bank Statement",
      "Date Narration Debit/Credit Balance",
      "01/12/2026 UPI/DR/4123456/SWIGGY/UTIB",
      "swiggy@okaxis 480.00 49,520.00",
      "02/12/2026 NEFT/IN/HDFC0001/ACME SALARY 85,000.00 134,520.00",
      "03-Dec-2026 POS AMAZON PAY INDIA 1,299.50 133,220.50",
    ];

    const parsed = parseStatementPdfLines(lines);
    expect(parsed).toHaveLength(3);

    expect(parsed[0]).toMatchObject({
      date: "2026-12-01",
      merchant: "SWIGGY",
      amount: 480,
      type: "EXPENSE",
    });

    expect(parsed[1]).toMatchObject({
      date: "2026-12-02",
      merchant: "ACME SALARY",
      amount: 85000,
      type: "INCOME",
    });

    expect(parsed[2]).toMatchObject({
      date: "2026-12-03",
      amount: 1299.5,
      type: "EXPENSE",
    });
  });

  it("parses single-amount Cr/Dr tagged lines", () => {
    const lines = [
      "10/11/2026 UPI/DR/9988/ZOMATO 320.00 Dr",
      "11/11/2026 INTEREST CREDIT 145.25 Cr",
    ];

    const parsed = parseStatementPdfLines(lines);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].type).toBe("EXPENSE");
    expect(parsed[0].amount).toBe(320);
    expect(parsed[1].type).toBe("INCOME");
    expect(parsed[1].amount).toBe(145.25);
  });
});
