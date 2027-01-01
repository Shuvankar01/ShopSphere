import { test, expect } from "@playwright/test";
import { registerViaAPI } from "./helpers";
import * as fs from "fs";
import * as path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Phase 20E.3 Variant Purchase Lifecycle Acceptance", () => {
  let adminToken: string;
  let customerToken: string;
  let productId: string;
  let v1Id: string;
  let v2Id: string;
  const timestamp = Date.now();
  const v1Sku = `POLO-NVY-M-${timestamp}`;
  const v2Sku = `POLO-CRM-L-${timestamp}`;

  test.beforeAll(async ({ request }) => {
    // 1. Log in as admin to manage catalog
    const loginResp = await request.post(`${API_BASE}/api/auth/login`, {
      data: {
        email: "admin@shopsphere.com",
        password: "admin123",
      },
    });
    if (!loginResp.ok()) {
      throw new Error(`Admin login failed: ${loginResp.status()} ${await loginResp.text()}`);
    }
    const adminData = await loginResp.json();
    adminToken = adminData.access_token;

    // Fetch categories
    const catResp = await request.get(`${API_BASE}/api/categories`);
    const cats = await catResp.json();
    const catId = cats[0]?.id;

    // 2. Create product with multiple variant attributes
    const prodResp = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: `Performance Polo ${timestamp}`,
        description:
          "Breathable moisture-wicking athletic polo shirt with multi-attribute sizing and colorways.",
        price: "999.00",
        mrp: "1999.00",
        stock: 23,
        category_id: catId,
      },
    });
    if (!prodResp.ok()) {
      throw new Error(`Product creation failed: ${prodResp.status()} ${await prodResp.text()}`);
    }
    const prodData = await prodResp.json();
    productId = prodData.id;

    // Attach genuine local SVG product images
    await request.post(`${API_BASE}/api/products/${productId}/images`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        url: "/images/products/fashion/polo-everyday.svg",
        alt_text: "Performance Polo Front View",
        sort_order: 0,
      },
    });
    await request.post(`${API_BASE}/api/products/${productId}/images`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        url: "/images/products/fashion/polo-everyday-alt.svg",
        alt_text: "Performance Polo Alternate View",
        sort_order: 1,
      },
    });

    // 3. Create Variant 1: Navy / Medium (price_override 1299.00, stock 15)
    const v1Resp = await request.post(`${API_BASE}/api/products/${productId}/variants`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: "Navy Blue / M",
        sku: v1Sku,
        price_override: "1299.00",
        stock: 15,
        attributes: JSON.stringify({ Color: "Navy Blue", Size: "M" }),
      },
    });
    if (!v1Resp.ok()) {
      throw new Error(`Variant 1 creation failed: ${v1Resp.status()} ${await v1Resp.text()}`);
    }
    const v1Data = await v1Resp.json();
    v1Id = v1Data.id;

    // 4. Create Variant 2: Crimson / Large (price_override 1499.00, stock 8)
    const v2Resp = await request.post(`${API_BASE}/api/products/${productId}/variants`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: "Crimson Red / L",
        sku: v2Sku,
        price_override: "1499.00",
        stock: 8,
        attributes: JSON.stringify({ Color: "Crimson Red", Size: "L" }),
      },
    });
    if (!v2Resp.ok()) {
      throw new Error(`Variant 2 creation failed: ${v2Resp.status()} ${await v2Resp.text()}`);
    }
    const v2Data = await v2Resp.json();
    v2Id = v2Data.id;

    // Ensure output directories exist
    const resultsDir = path.resolve(process.cwd(), "test-results");
    const reportsDir = path.resolve(process.cwd(), "../docs/reports/screenshots");
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
  });

  test("full purchase lifecycle: variant selection, cart segregation, quantity update, checkout, snapshot, cancellation", async ({
    page,
    request,
  }) => {
    test.setTimeout(60000);

    // Register unique customer
    const custEmail = `cust_${Date.now()}@example.com`;
    customerToken = await registerViaAPI(
      page,
      custEmail,
      "Password123!",
      "Purchase Acceptance Customer",
    );

    // Set desktop viewport (1280x900)
    await page.setViewportSize({ width: 1280, height: 900 });

    // Step 1: Open product PDP
    await page.goto(`/products/${productId}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 10000 });

    // Step 2: Verify multi-attribute selectors (Color and Size)
    const navyButton = page.getByRole("radio", { name: "Navy Blue", exact: true });
    const crimsonButton = page.getByRole("radio", { name: "Crimson Red", exact: true });
    const mButton = page.getByRole("radio", { name: "M", exact: true });
    const lButton = page.getByRole("radio", { name: "L", exact: true });

    await expect(navyButton).toBeVisible();
    await expect(crimsonButton).toBeVisible();
    await expect(mButton).toBeVisible();
    await expect(lButton).toBeVisible();

    // Select Navy Blue and M
    await navyButton.click();
    await mButton.click();

    // Verify SKU and Price updated to Variant 1 override
    await expect(page.getByText(new RegExp(`SKU: ${v1Sku}`, "i"))).toBeVisible();
    await expect(page.getByText(/₹1,299/).first()).toBeVisible();

    // Capture screenshot: Multi-attribute variant PDP with selection
    await page.screenshot({ path: "test-results/01_pdp_variant_selection.png", fullPage: true });

    // Step 3: Add Variant 1 to cart
    const addToCartBtn = page.getByRole("button", { name: /Add to cart/i }).first();
    await addToCartBtn.click();
    await expect(page.getByText(/Added to cart/i).first()).toBeVisible({ timeout: 10000 });

    // Step 4: Select Variant 2 (Crimson Red and L)
    await crimsonButton.click();
    await lButton.click();

    // Verify SKU and Price updated to Variant 2 override
    await expect(page.getByText(new RegExp(`SKU: ${v2Sku}`, "i"))).toBeVisible();
    await expect(page.getByText(/₹1,499/).first()).toBeVisible();

    // Step 5: Add Variant 2 to cart
    await addToCartBtn.click();
    await expect(page.getByText(/Added to cart/i).first()).toBeVisible({ timeout: 10000 });

    // Step 6: Navigate to Cart and verify two distinct line items
    await page.goto("/cart");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Your cart/i })).toBeVisible();

    // Check line 1: Navy Blue / M
    await expect(page.getByText(/Navy Blue \/ M/i)).toBeVisible();
    await expect(page.getByText(new RegExp(`SKU: ${v1Sku}`, "i"))).toBeVisible();

    // Check line 2: Crimson Red / L
    await expect(page.getByText(/Crimson Red \/ L/i)).toBeVisible();
    await expect(page.getByText(new RegExp(`SKU: ${v2Sku}`, "i"))).toBeVisible();

    // Initial subtotal: 1299 + 1499 = 2798
    await expect(page.getByText(/₹2,798/).first()).toBeVisible();

    // Capture screenshot: Cart containing two variants of the same product
    await page.screenshot({ path: "test-results/02_cart_two_variants.png", fullPage: true });

    // Step 7: Increase quantity on Item 1 (Navy Blue / M)
    const navyCard = page.locator("div.flex.gap-4.rounded-xl").filter({ hasText: "Navy Blue / M" });
    const plusBtn = navyCard.getByRole("button", { name: /Increase quantity/i });
    await plusBtn.click();

    // Wait for subtotal to update to 2 * 1299 + 1499 = 4097
    await expect(page.getByText(/₹4,097/).first()).toBeVisible({ timeout: 10000 });
    // Verify Item 1 quantity display shows 2
    await expect(navyCard.getByText("2", { exact: true })).toBeVisible();

    // Capture screenshot: Cart with quantity updated
    await page.screenshot({ path: "test-results/03_cart_quantity_updated.png", fullPage: true });

    // Step 8: Proceed to Checkout
    const checkoutBtn = page.getByRole("button", { name: /Proceed to Checkout/i });
    await checkoutBtn.click();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Checkout/i })).toBeVisible();

    // Fill shipping address
    await page.locator('input[name="full_name"]').fill("Test Lifecycle Customer");
    await page.locator('input[name="address_line"]').fill("456 Commerce Boulevard, Suite 101");
    await page.locator('input[name="city"]').fill("Bengaluru");
    await page.locator('input[name="postal_code"]').fill("560001");
    await page.locator('input[name="country"]').fill("India");

    // Verify order review displays both variants with SKU
    await expect(page.getByText(/Navy Blue \/ M/i)).toBeVisible();
    await expect(page.getByText(new RegExp(v1Sku, "i"))).toBeVisible();
    await expect(page.getByText(/Crimson Red \/ L/i)).toBeVisible();
    await expect(page.getByText(new RegExp(v2Sku, "i"))).toBeVisible();

    // Capture screenshot: Checkout review showing variant SKU and options
    await page.screenshot({ path: "test-results/04_checkout_review_variants.png", fullPage: true });

    // Step 9: Complete purchase
    const placeOrderBtn = page.getByRole("button", { name: /Place Demo Order/i });
    await placeOrderBtn.click();

    // Expect redirection to order detail page
    await expect(page).toHaveURL(/\/orders\/[a-f0-9-]+/, { timeout: 15000 });
    await page.waitForLoadState("networkidle");

    // Verify order detail displays snapshot details
    await expect(page.getByText(/Option: Navy Blue \/ M/i)).toBeVisible();
    await expect(page.getByText(new RegExp(v1Sku, "i"))).toBeVisible();
    await expect(page.getByText(/Option: Crimson Red \/ L/i)).toBeVisible();
    await expect(page.getByText(new RegExp(v2Sku, "i"))).toBeVisible();

    // Capture screenshot: Order detail showing historical variant snapshot
    await page.screenshot({
      path: "test-results/05_order_detail_variant_snapshot.png",
      fullPage: true,
    });

    // Step 10: Cancel order and verify inventory restoration
    const cancelOrderBtn = page.getByRole("button", { name: /Cancel order/i });
    await expect(cancelOrderBtn).toBeVisible();
    await cancelOrderBtn.click();

    // Dialog opens: select reason radio 'change_of_mind'
    const reasonRadio = page.locator('input[name="cancel-reason"][value="change_of_mind"]');
    await reasonRadio.check();

    const confirmCancelBtn = page.getByRole("button", { name: /Confirm cancellation/i });
    await confirmCancelBtn.click();

    // Verify toast and cancelled status badge
    await expect(page.getByText(/Order cancelled/i).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Cancelled/i).first()).toBeVisible({ timeout: 10000 });

    // Verify backend inventory restored via API
    const checkProd = await request.get(`${API_BASE}/api/products/${productId}`);
    const checkProdData = await checkProd.json();
    const v1Checked = checkProdData.variants.find(
      (v: { id: string; stock: number }) => v.id === v1Id,
    );
    const v2Checked = checkProdData.variants.find(
      (v: { id: string; stock: number }) => v.id === v2Id,
    );

    // Initial stock was 15 for V1 and 8 for V2. After cancelling order (qty 2 and 1), restored to 15 and 8.
    expect(v1Checked.stock).toBe(15);
    expect(v2Checked.stock).toBe(8);

    // Step 11: Mobile viewport verification (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/products/${productId}`);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: "test-results/06_mobile_pdp_390x844.png", fullPage: true });

    // Add variant to cart on mobile to show in mobile cart
    const mobileNavy = page.getByRole("radio", { name: "Navy Blue", exact: true });
    const mobileM = page.getByRole("radio", { name: "M", exact: true });
    await mobileNavy.click();
    await mobileM.click();
    const mobileAdd = page.getByRole("button", { name: /Add to cart/i }).first();
    await mobileAdd.click();
    await expect(page.getByText(/Added to cart/i)).toBeVisible({ timeout: 10000 });

    await page.goto("/cart");
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: "test-results/07_mobile_cart_390x844.png", fullPage: true });

    // Copy screenshots to docs/reports/screenshots for permanent documentation
    const srcDir = path.resolve(process.cwd(), "test-results");
    const destDir = path.resolve(process.cwd(), "../docs/reports/screenshots");
    const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".png"));
    for (const f of files) {
      fs.copyFileSync(path.join(srcDir, f), path.join(destDir, f));
    }
  });
});
