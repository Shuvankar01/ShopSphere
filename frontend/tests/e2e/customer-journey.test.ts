import { test, expect } from "@playwright/test";
import { loginViaAPI, registerViaAPI, loginViaUI, attemptInvalidLoginViaUI } from "./helpers";

test.describe("Customer journey", () => {
  test("customer can register and access dashboard", async ({ page }) => {
    const email = `e2e_customer_${Date.now()}@example.com`;
    await registerViaAPI(page, email, "E2eTest123!", "E2E Test Customer");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });
  });

  test("customer can log in via UI form", async ({ page }) => {
    const email = `e2e_ui_login_${Date.now()}@example.com`;
    const password = "E2eTest123!";
    await registerViaAPI(page, email, password, "E2E Test Customer");

    // Clear API tokens so we test pure UI login
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());

    // Log in via the actual UI form
    await loginViaUI(page, email, password);
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });
    await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
  });

  test("invalid login via UI form shows error", async ({ page }) => {
    // Register a valid user first
    const email = `e2e_invalid_${Date.now()}@example.com`;
    await registerViaAPI(page, email, "E2eTest123!", "E2E Invalid Customer");

    // Clear API tokens so we test pure UI login
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());

    // Attempt login with wrong password via UI form
    await attemptInvalidLoginViaUI(page, email, "WrongPassword123!");
  });

  test("customer can access dashboard after registration", async ({ page }) => {
    const email = `e2e_dashboard_${Date.now()}@example.com`;
    await registerViaAPI(page, email, "E2eTest123!", "E2E Dashboard Customer");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });

    // Navigate directly to order history page
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/orders/, { timeout: 10000 });
  });
});
