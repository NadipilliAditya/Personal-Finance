import { test, expect } from "@playwright/test";

test.describe("Personal Finance Dashboard E2E", () => {
  test("renders landing page with navigation to login and register", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: "LedgerFlow" })).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Create free account/i })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Try Demo Mode/i })
    ).toBeVisible();
  });

  test("redirects unauthenticated user from /dashboard to /login", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    await expect(
      page.getByRole("button", { name: /Sign in with Demo Account/i })
    ).toBeVisible();

    const providersRes = await page.request.get("/api/auth/providers");
    const providers = await providersRes.json();
    if (providers?.google) {
      await expect(
        page.getByRole("button", { name: /Continue with Google/i })
      ).toBeVisible();
    }
  });

  test("register page validates input fields", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Full Name").fill("Test User");
    await page.getByLabel("Email").fill("test@example.com");
    await page.getByLabel("Password").fill("weak");
    await page.getByRole("button", { name: /Create account/i }).click();
    await expect(
      page.getByText(/Password must be at least 8 characters/i)
    ).toBeVisible();
  });

  test("signs in with demo account and navigates dashboard pages", async ({
    page,
  }) => {
    await page.goto("/login");
    await page
      .getByRole("button", { name: /Sign in with Demo Account/i })
      .click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByText("Total Balance")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("Total Income")).toBeVisible();

    await page.getByRole("link", { name: "Transactions" }).click();
    await expect(page).toHaveURL(/\/dashboard\/transactions/);
    await expect(page.getByRole("heading", { name: "Transactions" })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("link", { name: "Accounts" }).click();
    await expect(page).toHaveURL(/\/dashboard\/accounts/);
    await expect(page.getByText("Chase Total Checking")).toBeVisible({
      timeout: 15_000,
    });
  });
});

