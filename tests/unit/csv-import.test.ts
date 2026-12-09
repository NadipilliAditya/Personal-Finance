import { describe, expect, it } from "vitest";
import { parseFlexibleDate, parseStatementCsv } from "@/lib/import/csv-statement";

describe("Indian Bank Statement CSV Importer", () => {
  it("parses DD/MM/YYYY and DD-MMM-YYYY dates accurately", () => {
    expect(parseFlexibleDate("05/12/2026")).toBe("2026-12-05");
    expect(parseFlexibleDate("05-Dec-2026")).toBe("2026-12-05");
    expect(parseFlexibleDate("2026-12-05")).toBe("2026-12-05");
  });

  it("parses Indian bank CSV statements with banner rows and Debit/Credit columns", () => {
    const csv = `Account Statement - HDFC Bank
Account Number: XXXX4821

Txn Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/12/2026,"UPI/DR/4123456/SWIGGY/UTIB/swiggy@okaxis",480.00,,45000.00
02/12/2026,"NEFT/IN/HDFC0001/ACME INDIA SALARY",,85000.00,130000.00
03-Dec-2026,"POS 4321 AMAZON PAY INDIA","1,299.50",,128700.50
`;

    const result = parseStatementCsv(csv);
    expect(result.transactions).toHaveLength(3);

    expect(result.transactions[0]).toEqual({
      date: "2026-12-01",
      merchant: "SWIGGY",
      description: "UPI/DR/4123456/SWIGGY/UTIB/swiggy@okaxis",
      amount: 480,
      type: "EXPENSE",
    });

    expect(result.transactions[1]).toEqual({
      date: "2026-12-02",
      merchant: "ACME INDIA SALARY",
      description: "NEFT/IN/HDFC0001/ACME INDIA SALARY",
      amount: 85000,
      type: "INCOME",
    });

    expect(result.transactions[2]).toEqual({
      date: "2026-12-03",
      merchant: "POS 4321 AMAZON PAY INDIA",
      description: "POS 4321 AMAZON PAY INDIA",
      amount: 1299.5,
      type: "EXPENSE",
    });
  });

  it("handles single Amount column with Dr/Cr type indicator", () => {
    const csv = `Date,Particulars,Type,Amount
10/11/2026,UPI/DR/9988/ZOMATO,Dr,320.00
11/11/2026,INTEREST CREDIT,Cr,145.25
`;
    const result = parseStatementCsv(csv);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0].type).toBe("EXPENSE");
    expect(result.transactions[0].amount).toBe(320);
    expect(result.transactions[1].type).toBe("INCOME");
    expect(result.transactions[1].amount).toBe(145.25);
  });
});
