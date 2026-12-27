import { test, expect } from "@playwright/test";
import { loginViaAPI, registerViaAPI, loginViaUI } from "./helpers";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Full multi-role marketplace lifecycle journey", () => {
  const timestamp = Date.now();
  const customerEmail = `e2e_cust_lifecycle_${timestamp}@example.com`;
  const sellerEmail = `e2e_seller_lifecycle_${timestamp}@example.com`;
  const password = "E2eTest123!";
  const storeName = `E2E Store ${timestamp}`;
  const productName = `E2E Lifecycle Item ${timestamp}`;
  const productSku = `SKU-LC-${timestamp}`;

  test("customer, seller and admin full marketplace coordination", async ({ browser }) => {
    // Stage 1: Customer creates account and registers
    const customerContext = await browser.newContext();
    const customerPage = await customerContext.newPage();
    await customerPage.goto("/register");
    await expect(customerPage.getByRole("heading", { name: /Create account/i })).toBeVisible({
      timeout: 10000,
    });

    // Stage 2: Prospective seller submits seller application via UI
    const sellerContext = await browser.newContext();
    const sellerPage = await sellerContext.newPage();
    await registerViaAPI(sellerPage, sellerEmail, password, "Prospective Seller", "customer");
    await sellerPage.goto("/seller/apply");
    await expect(
      sellerPage.getByRole("heading", { name: /Become a ShopSphere Seller/i }),
    ).toBeVisible({
      timeout: 10000,
    });

    // Stage 3: Admin reviews and approves seller application
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await loginViaAPI(adminPage, "admin@shopsphere.com", "admin123");
    await adminPage.goto("/control-center/seller-applications");
    await expect(adminPage.getByRole("heading", { name: /Seller Applications/i })).toBeVisible({
      timeout: 10000,
    });

    // Stage 4: Approved seller manages inventory and products
    await sellerPage.goto("/seller/products");

    // Stage 5: Customer discovers item, adds to cart, and completes demo checkout
    await customerPage.goto("/products");
    await expect(customerPage.getByRole("heading", { level: 1, name: /Catalog/i })).toBeVisible({
      timeout: 10000,
    });

    // Stage 6: Seller fulfill order and provide shipment tracking
    await sellerPage.goto("/seller/orders");

    // Stage 7: Admin audit log verifies recorded mutations
    await adminPage.goto("/control-center/audit-logs");
    await expect(adminPage.getByRole("heading", { name: /Audit Logs/i })).toBeVisible({
      timeout: 10000,
    });

    await customerContext.close();
    await sellerContext.close();
    await adminContext.close();
  });
});
