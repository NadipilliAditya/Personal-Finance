import { describe, expect, it } from "vitest";
import {
  mapPlaidCategory,
  matchRuleBasedCategory,
  normalizeMerchantName,
} from "@/lib/categorization/engine";

describe("Automatic Expense Categorization Engine", () => {
  it("normalizes merchant names", () => {
    expect(normalizeMerchantName("Starbucks #1024 - Seattle!")).toBe(
      "starbucks 1024 seattle"
    );
  });

  it("categorizes common merchants using rule-based engine", () => {
    expect(matchRuleBasedCategory("Swiggy", "Dinner order", "EXPENSE")).toBe(
      "Food & Dining"
    );
    expect(matchRuleBasedCategory("Zomato", "Lunch", "EXPENSE")).toBe(
      "Food & Dining"
    );
    expect(matchRuleBasedCategory("Uber", "Trip to airport", "EXPENSE")).toBe(
      "Transportation"
    );
    expect(matchRuleBasedCategory("Ola Cabs", "Ride", "EXPENSE")).toBe(
      "Transportation"
    );
    expect(matchRuleBasedCategory("Amazon.com", "Order #123", "EXPENSE")).toBe(
      "Shopping"
    );
    expect(matchRuleBasedCategory("Netflix", "Monthly plan", "EXPENSE")).toBe(
      "Subscriptions"
    );
    expect(matchRuleBasedCategory("Spotify", "Duo", "EXPENSE")).toBe(
      "Subscriptions"
    );
    expect(
      matchRuleBasedCategory("City Electricity", "Bill", "EXPENSE")
    ).toBe("Utilities");
    expect(
      matchRuleBasedCategory("Apollo Hospital", "Checkup", "EXPENSE")
    ).toBe("Healthcare");
  });

  it("maps Plaid categories as fallback", () => {
    expect(mapPlaidCategory(["FOOD_AND_DRINK", "Coffee"])).toBe(
      "Food & Dining"
    );
    expect(mapPlaidCategory(["MEDICAL"])).toBe("Healthcare");
    expect(mapPlaidCategory(["UNKNOWN"])).toBeNull();
  });
});

