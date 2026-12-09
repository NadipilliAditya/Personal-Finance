import { describe, expect, it } from "vitest";
import { computeBudgetAlertState } from "@/services/budget.service";
import { classifyFrequency } from "@/services/recurring.service";
import { decryptSecret, encryptSecret } from "@/lib/security/encryption";

describe("Budget Alerts, Recurring Classification & Token Encryption", () => {
  it("computes budget alert states at 50/75/90/100 thresholds", () => {
    expect(computeBudgetAlertState(25)).toBe("SAFE");
    expect(computeBudgetAlertState(50)).toBe("WARNING");
    expect(computeBudgetAlertState(75)).toBe("NEAR_LIMIT");
    expect(computeBudgetAlertState(90)).toBe("CRITICAL");
    expect(computeBudgetAlertState(100)).toBe("EXCEEDED");
    expect(computeBudgetAlertState(145)).toBe("EXCEEDED");
  });

  it("classifies recurring intervals accurately", () => {
    expect(classifyFrequency(7)).toBe("WEEKLY");
    expect(classifyFrequency(30)).toBe("MONTHLY");
    expect(classifyFrequency(91)).toBe("QUARTERLY");
    expect(classifyFrequency(365)).toBe("YEARLY");
    expect(classifyFrequency(17)).toBeNull();
  });

  it("encrypts and decrypts Plaid access tokens with AES-256-GCM", () => {
    process.env.ENCRYPTION_KEY =
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const secret = "access-sandbox-12345678-abcd-efgh";
    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(secret);
  });
});

