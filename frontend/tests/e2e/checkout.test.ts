import { test, expect } from "@playwright/test";
import { registerViaAPI, createTestProduct, deleteTestProduct } from "./helpers";

test.describe("Cart and checkout", () => {
  test("customer can add product to cart", async ({ page }) => {
    const email = `e2e_cart_${Date.now()}@example.com`;
    const token = await registerViaAPI(page, email, "E2eTest123!", "E2E Cart Customer", "seller");

    const productId = await createTestProduct(page, token);

    try {
      // Navigate directly to the product detail page using the known product ID
      await page.goto(`/products/${productId}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10000 });

      const addButton = page.getByRole("button", { name: /Add to cart/ });
      await expect(addButton).toBeVisible({ timeout: 10000 });
      await addButton.click();
      await expect(page.getByText(/Added to cart/)).toBeVisible({ timeout: 10000 });
    } finally {
      await deleteTestProduct(page, token, productId);
    }
  });

  test("customer can complete demo checkout", async ({ page }) => {
    const email = `e2e_checkout_${Date.now()}@example.com`;
    const token = await registerViaAPI(page, email, "E2eTest123!", "E2E Cart Customer", "seller");

    const productId = await createTestProduct(page, token);

    try {
      // Navigate directly to the product detail page using the known product ID
      await page.goto(`/products/${productId}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10000 });

      const addButton = page.getByRole("button", { name: /Add to cart/ });
      await expect(addButton).toBeVisible({ timeout: 10000 });
      await addButton.click();
      await expect(page.getByText(/Added to cart/)).toBeVisible({ timeout: 15000 });

      await page.goto("/cart");
      await expect(page.getByRole("heading", { name: /Your Cart/i })).toBeVisible();

      await page.getByRole("button", { name: /Proceed to Checkout/i }).click();
      await expect(page.getByRole("heading", { name: /Checkout/ })).toBeVisible();

      await page.locator('input[name="full_name"]').fill("Test Customer");
      await page.locator('input[name="address_line"]').fill("123 Test Street");
      await page.locator('input[name="city"]').fill("Test City");
      await page.locator('input[name="postal_code"]').fill("12345");
      await page.locator('input[name="country"]').fill("Test Country");

      await page.getByRole("button", { name: /Place Demo Order/i }).click();
      await expect(page).toHaveURL(/\/orders\//, { timeout: 15000 });
    } finally {
      await deleteTestProduct(page, token, productId);
    }
  });

  test("customer can view order history", async ({ page }) => {
    const email = `e2e_orders_${Date.now()}@example.com`;
    await registerViaAPI(page, email, "E2eTest123!", "E2E Cart Customer");
    await page.goto("/dashboard");
    await expect(page).toHaveURL("/dashboard", { timeout: 10000 });

    // Navigate directly to order history page
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/orders/, { timeout: 10000 });
  });
});
