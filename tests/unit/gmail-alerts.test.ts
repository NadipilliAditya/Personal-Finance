import { describe, expect, it } from "vitest";
import { parseIndianBankAlertEmail } from "@/lib/import/gmail-alerts";

describe("Indian Bank Gmail Alert Parser", () => {
  it("parses HDFC UPI debit alert email", () => {
    const parsed = parseIndianBankAlertEmail({
      messageId: "msg_hdfc_1",
      from: "alerts@hdfcbank.net",
      subject: "Alert: Rs. 480.00 debited from A/c **4821",
      body: "Dear Customer, Rs. 480.00 has been debited from account **4821 to VPA swiggy@okaxis on 05-12-2026. Info: UPI/SWIGGY.",
      internalDate: "1796460000000",
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.bankName).toBe("HDFC Bank");
    expect(parsed?.accountMask).toBe("4821");
    expect(parsed?.amount).toBe(480);
    expect(parsed?.type).toBe("EXPENSE");
    expect(parsed?.currency).toBe("INR");
  });

  it("parses SBI salary credit alert email", () => {
    const parsed = parseIndianBankAlertEmail({
      messageId: "msg_sbi_2",
      from: "sbialerts@sbi.co.in",
      subject: "INR 85,000.00 credited to your A/c XX9034",
      body: "Your SBI A/c XX9034 is credited by INR 85,000.00 on 01/12/2026 via NEFT from ACME INDIA.",
      internalDate: "1796460000000",
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.bankName).toBe("State Bank of India (SBI)");
    expect(parsed?.accountMask).toBe("9034");
    expect(parsed?.amount).toBe(85000);
    expect(parsed?.type).toBe("INCOME");
  });

  it("ignores OTP emails without debit/credit transactions", () => {
    const parsed = parseIndianBankAlertEmail({
      messageId: "msg_otp_3",
      from: "alerts@icicibank.com",
      subject: "OTP for your ICICI Bank transaction",
      body: "482910 is your One Time Password for INR 1,500 transaction. Do not share OTP.",
    });

    expect(parsed).toBeNull();
  });
});
