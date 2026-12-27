import { test, expect } from "@playwright/test";
import {
  loginViaAPI,
  registerViaAPI,
  loginViaUI,
  createTestProduct,
  deleteTestProduct,
} from "./helpers";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Seller access", () => {
  test("seller can register and access seller dashboard", async ({ page }) => {
    const sellerEmail = `e2e_seller_${Date.now()}@example.com`;
    await registerViaAPI(page, sellerEmail, "E2eTest123!", "E2E Test Seller", "seller");
    await page.goto("/seller/dashboard");
    await expect(page).toHaveURL("/seller/dashboard", { timeout: 10000 });
    await page.goto("/seller/products");
    await expect(page).toHaveURL("/seller/products", { timeout: 10000 });
  });

  test("customer cannot access seller routes", async ({ page }) => {
    const customerEmail = `e2e_customer_${Date.now()}@example.com`;
    await registerViaAPI(page, customerEmail, "E2eTest123!", "E2E Test Customer", "customer");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });

    await page.goto("/seller/products");
    await expect(page).not.toHaveURL("/seller/products");
  });

  test("seller cannot access another seller's product", async ({ page }) => {
    // Seller A creates a product via API
    const sellerAEmail = `e2e_seller_a_${Date.now()}@example.com`;
    const sellerAToken = await registerViaAPI(
      page,
      sellerAEmail,
      "E2eTest123!",
      "Seller A",
      "seller",
    );
    const productId = await createTestProduct(page, sellerAToken);

    // Seller B registers and logs in via UI
    const sellerBEmail = `e2e_seller_b_${Date.now()}@example.com`;
    const sellerBToken = await registerViaAPI(
      page,
      sellerBEmail,
      "E2eTest123!",
      "Seller B",
      "seller",
    );
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await loginViaUI(page, sellerBEmail, "E2eTest123!");

    // Seller B tries to update Seller A's product via API - should be rejected
    const updateResp = await page.request.put(`${API_BASE}/api/products/${productId}`, {
      data: { name: "Hacked by seller B" },
      headers: { Authorization: `Bearer ${sellerBToken}` },
    });
    expect(updateResp.status()).toBe(403);

    // Seller B tries to delete Seller A's product via API - should be rejected
    const deleteResp = await page.request.delete(`${API_BASE}/api/products/${productId}`, {
      headers: { Authorization: `Bearer ${sellerBToken}` },
    });
    expect(deleteResp.status()).toBe(403);

    // Clean up: seller A deletes their own product
    await deleteTestProduct(page, sellerAToken, productId);
  });
});

test.describe("Admin access", () => {
  test("admin can log in via UI form and access control center", async ({ page }) => {
    // Clear any API tokens so we test pure UI login
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await loginViaUI(page, "admin@shopsphere.com", "admin123");
    await expect(page).toHaveURL("/control-center", { timeout: 10000 });
  });

  test("customer cannot access admin routes", async ({ page }) => {
    const customerEmail = `e2e_customer_${Date.now()}@example.com`;
    await registerViaAPI(page, customerEmail, "E2eTest123!", "E2E Test Customer", "customer");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });

    await page.goto("/control-center");
    await expect(page).not.toHaveURL("/control-center");
  });

  test("seller cannot access admin routes", async ({ page }) => {
    const sellerEmail = `e2e_seller_${Date.now()}@example.com`;
    await registerViaAPI(page, sellerEmail, "E2eTest123!", "E2E Test Seller", "seller");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });

    await page.goto("/control-center");
    await expect(page).not.toHaveURL("/control-center");
  });

  test("admin can view products via UI login", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await loginViaUI(page, "admin@shopsphere.com", "admin123");
    await page.goto("/control-center/products");
    await expect(page).toHaveURL("/control-center/products", { timeout: 10000 });
  });

  test("admin can access audit logs via UI login", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await loginViaUI(page, "admin@shopsphere.com", "admin123");
    await page.goto("/control-center/audit-logs");
    await expect(page).toHaveURL("/control-center/audit-logs", { timeout: 10000 });
  });
});
