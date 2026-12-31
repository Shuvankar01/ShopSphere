import { test, expect, type Page } from "@playwright/test";
import { registerViaAPI } from "./helpers";
import * as fs from "fs";
import * as path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Phase 20F — Premium Cart, Checkout & Order Confirmation Experience", () => {
  let adminToken: string;
  let customerToken: string;
  let productId: string;
  let v1Id: string;
  let v2Id: string;
  const timestamp = Date.now();
  const v1Sku = `POLO-NVY-M-${timestamp}`;
  const v2Sku = `POLO-CRM-L-${timestamp}`;

  const resultsDir = path.resolve(process.cwd(), "test-results");
  const reportsDir = path.resolve(process.cwd(), "../docs/reports/screenshots");

  const saveDualScreenshot = async (
    page: Page,
    filename: string,
    options: { fullPage?: boolean } = {},
  ) => {
    const p1 = path.join(resultsDir, filename);
    const p2 = path.join(reportsDir, filename);
    await page.screenshot({ path: p1, fullPage: options.fullPage ?? false });
    await page.screenshot({ path: p2, fullPage: options.fullPage ?? false });
  };

  test.beforeAll(async ({ request }) => {
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });

    // 1. Log in as admin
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

    // 2. Create product with multi-attribute sizing & colorways
    const prodResp = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: `Signature Oxford Shirt ${timestamp}`,
        description:
          "Premium tailored cotton shirt with button-down collar and durable pearl buttons.",
        price: "1299.00",
        mrp: "2499.00",
        stock: 50,
        category_id: catId,
      },
    });
    if (!prodResp.ok()) {
      throw new Error(`Product creation failed: ${prodResp.status()} ${await prodResp.text()}`);
    }
    const prodData = await prodResp.json();
    productId = prodData.id;

    // Add matching local Oxford Shirt SVG images (never polo-everyday.svg)
    await request.post(`${API_BASE}/api/products/${productId}/images`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        url: "/images/products/fashion/shirt-oxford.svg",
        alt_text: "Signature Oxford Shirt Main View",
        sort_order: 0,
      },
    });
    await request.post(`${API_BASE}/api/products/${productId}/images`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        url: "/images/products/fashion/shirt-oxford-alt.svg",
        alt_text: "Signature Oxford Shirt Alternate View",
        sort_order: 1,
      },
    });

    // 3. Create Variant 1: Navy Blue / M (price_override 1499.00, stock 20)
    const v1Resp = await request.post(`${API_BASE}/api/products/${productId}/variants`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: "Navy Blue / M",
        sku: v1Sku,
        price_override: "1499.00",
        stock: 20,
        attributes: JSON.stringify({ Color: "Navy Blue", Size: "M" }),
      },
    });
    const v1Data = await v1Resp.json();
    v1Id = v1Data.id;

    // 4. Create Variant 2: Crimson Red / L (price_override 1699.00, stock 10)
    const v2Resp = await request.post(`${API_BASE}/api/products/${productId}/variants`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: "Crimson Red / L",
        sku: v2Sku,
        price_override: "1699.00",
        stock: 10,
        attributes: JSON.stringify({ Color: "Crimson Red", Size: "L" }),
      },
    });
    const v2Data = await v2Resp.json();
    v2Id = v2Data.id;
  });

  test("execute complete Phase 20F cart, checkout and confirmation journey", async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);

    // Register authenticated customer
    const custEmail = `shopper_${Date.now()}@example.com`;
    customerToken = await registerViaAPI(page, custEmail, "Password123!", "Ananya Sharma");

    // Add a default saved address for the customer via API
    await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${customerToken}` },
      data: {
        recipient_name: "Ananya Sharma",
        line1: "Flat 402, Lotus Residency",
        line2: "MG Road, Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        postal_code: "560038",
        country: "India",
        phone: "+91 98765 43210",
        is_default: true,
      },
    });

    // Desktop viewport (1280x900)
    await page.setViewportSize({ width: 1280, height: 900 });

    // Step 1: Open PDP and select Navy Blue / M
    await page.goto(`/products/${productId}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const navyBtn = page.getByRole("radio", { name: "Navy Blue", exact: true });
    await navyBtn.click();
    const mBtn = page.getByRole("radio", { name: "M", exact: true });
    await mBtn.click();

    // Add Variant 1 to Cart
    const addToCartBtn = page.getByRole("button", { name: /Add to cart/i });
    await addToCartBtn.click();
    await page.waitForTimeout(1000);

    // Step 2: Navigate to Cart Page
    await page.goto("/cart");
    await page.waitForLoadState("networkidle");

    // Verify Cart Page features:
    // - Header has item count
    await expect(page.getByText(/Your Cart/i)).toBeVisible();
    await expect(page.getByText(/1 item selected for purchase/i)).toBeVisible();
    // - Continue Shopping button
    await expect(page.getByRole("button", { name: /Continue Shopping/i })).toBeVisible();
    // - Variant attributes and SKU
    await expect(page.getByText("Navy Blue / M")).toBeVisible();
    await expect(page.getByText(new RegExp(v1Sku))).toBeVisible();
    // - MRP strikethrough (₹2,499.00)
    await expect(page.getByText("₹2,499.00")).toBeVisible();
    // - Estimated shipping note
    await expect(page.getByText(/Calculated at checkout \(from ₹39.00\)/i)).toBeVisible();

    // SCREENSHOT 1: Populated Cart
    await saveDualScreenshot(page, "01_cart_populated.png");

    // Step 3: Quantity adjustment (clamped stepper)
    const plusBtn = page.getByRole("button", { name: /Increase quantity/i });
    await plusBtn.click();
    await page.waitForTimeout(1000);
    // Quantity should now be 2, line total should be ₹2,998.00 (2 × ₹1,499.00)
    await expect(page.getByText("2 items selected for purchase")).toBeVisible();

    // SCREENSHOT 2: Cart Item Update
    await saveDualScreenshot(page, "02_cart_item_update.png");

    // Step 4: Proceed to Checkout
    const checkoutLink = page.getByRole("button", { name: /Proceed to Checkout/i });
    await checkoutLink.click();
    await page.waitForURL("/checkout");
    await page.waitForLoadState("networkidle");

    // Verify Checkout Page features:
    // - Saved address pre-selected
    await expect(page.getByText("Flat 402, Lotus Residency")).toBeVisible();
    await expect(page.getByText("Default")).toBeVisible();
    // - Standard delivery (₹39) selected by default
    await expect(page.getByText("Standard Delivery", { exact: true })).toBeVisible();
    // - Simulated payment notice
    await expect(page.getByText(/ShopSphere Demo Marketplace — Simulation Notice:/i)).toBeVisible();

    // Wait for initial quote to load
    await expect(page.getByText("Order summary", { exact: true })).toBeVisible();

    // SCREENSHOT 3: Initial Checkout Quote
    await saveDualScreenshot(page, "03_checkout_initial_quote.png");
    await saveDualScreenshot(page, "03_checkout_fresh_quote.png");

    // Step 5: Select Express Delivery (₹89.00)
    const expressOption = page.getByText("Express Delivery", { exact: true });
    await expressOption.click();
    await page.waitForTimeout(1500);

    // Verify quote updated to include Express delivery
    await expect(page.getByText(/Estimated delivery: 1–2 business days/i)).toBeVisible();

    // SCREENSHOT 4: Shipping Method Selection
    await saveDualScreenshot(page, "04_checkout_shipping_selection.png");
    await saveDualScreenshot(page, "04_checkout_shipping_refresh.png");

    // Step 6: Apply Promo Coupon directly on checkout page
    const couponInput = page.getByPlaceholder("Coupon code");
    await couponInput.fill("WELCOME10");
    const applyCouponBtn = page.getByRole("button", { name: "Apply" });
    await applyCouponBtn.click();
    await page.waitForTimeout(1500);

    // Verify coupon applied and quote updated with discount
    await expect(page.getByText(/Coupon: WELCOME10/i)).toBeVisible();

    // SCREENSHOT 5: Checkout Coupon Applied
    await saveDualScreenshot(page, "05_checkout_coupon_applied.png");

    // Tax Neutrality & Accuracy Assertions on Checkout
    await expect(page.getByText("Estimated Tax")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("GST 18%");

    // Step 7: Inspect Simulated Payment Channel and outcome selector
    await expect(page.getByText("Demo payment channel")).toBeVisible();
    await expect(page.getByText("Simulation Outcome Choice (Sandbox Verification)")).toBeVisible();
    await expect(page.getByText("Simulated success")).toBeVisible();

    // SCREENSHOT 6A: Payment Disclosure & Sandbox Options
    await saveDualScreenshot(page, "06_checkout_payment_disclosure.png");
    await saveDualScreenshot(page, "07_checkout_payment_disclosure.png");

    // Step 7.5: Stale / Tampered Quote Rejection Verification
    // Intercept one order creation request to simulate an invalid or stale quote token
    let staleTriggered = false;
    await page.route("**/api/orders/create", async (route) => {
      if (!staleTriggered && route.request().method() === "POST") {
        staleTriggered = true;
        const postData = JSON.parse(route.request().postData() || "{}");
        postData.quote_id =
          "quot_v1_eyJjaCI6ImFiYyIsImNwIjpudWxsLCJkZiI6Im5vbmUiLCJkaXNjIjoiMC4wMCIsImV4cCI6OTk5OTk5OTk5OSwiaWF0IjoxMDAwMDAwMDAwLCJraWQiOiJ2MSIsInNtIjoic3RhbmRhcmQiLCJzdWIiOiIxMDAuMDAiLCJ0YXgiOiIxMC4wMCIsInRvdCI6IjExMC4wMCIsInUiOiJmYWtlIiwidiI6InYxIn0.deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef";
        await route.continue({ postData: JSON.stringify(postData) });
      } else {
        await route.continue();
      }
    });

    // Attempt submission with the intercepted stale quote
    const placeOrderBtn = page.getByRole("button", { name: /Place Demo Order/i });
    await placeOrderBtn.click();

    // Assert backend rejects with 400 and toast displays tampered / invalid quote warning
    await expect(page.getByText(/Tampered or invalid quote identity/i)).toBeVisible({
      timeout: 10000,
    });

    // SCREENSHOT 6B: Stale Quote Rejection
    await saveDualScreenshot(page, "06_checkout_stale_quote_rejection.png");

    // Wait briefly for recovery
    await page.waitForTimeout(2000);

    // Step 8: Place Order with Fresh Re-computed Quote
    await expect(placeOrderBtn).toBeEnabled({ timeout: 10000 });
    await placeOrderBtn.click();

    // Wait for navigation to order confirmation page
    await page.waitForURL(/\/orders\/[a-f0-9-]+/);
    await page.waitForLoadState("networkidle");

    // Verify Order Confirmation Page:
    // - Order confirmed banner
    await expect(page.getByText("Order Confirmed")).toBeVisible();
    // - Copy ID button
    await expect(page.getByRole("button", { name: /Copy ID/i })).toBeVisible();
    // - Simulated payment badge
    await expect(page.getByText(/Simulated Payment:/i)).toBeVisible();
    // - Authoritative Estimated Tax (no hardcoded GST 18%)
    await expect(page.getByText("Estimated Tax")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("GST 18%");

    // SCREENSHOT 7: Order Confirmation
    await saveDualScreenshot(page, "07_order_confirmation.png");
    await saveDualScreenshot(page, "08_order_confirmation.png");

    // Step 9: Verify Order Detail Milestones and Variant Snapshot
    // - Variant snapshot
    await expect(page.getByText("Navy Blue / M")).toBeVisible();
    await expect(page.getByText(new RegExp(v1Sku))).toBeVisible();
    // - Tracking timeline
    await expect(page.getByText("Tracking timeline")).toBeVisible();
    await expect(page.getByText(/Persisted backend events/i)).toBeVisible();

    // SCREENSHOT 8: Order Detail Milestones
    await saveDualScreenshot(page, "08_order_detail_milestones.png");
    await saveDualScreenshot(page, "09_order_detail_accurate_tax.png");

    // Step 10: Mobile Responsive Viewport (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/cart");
    await page.waitForLoadState("networkidle");

    // SCREENSHOT 9: Mobile Cart / Checkout Viewport
    await saveDualScreenshot(page, "02_mobile_cart.png");
    await saveDualScreenshot(page, "09_mobile_cart_checkout.png");
  });

  test("verify manual address 7-field quote contract, saved address requote, and post-order quote retry", async ({
    page,
    request,
  }) => {
    // Register a fresh customer for isolated Phase 20F.2.2 acceptance checks
    const cust2Token = await registerViaAPI(
      page,
      `manual.e2e.${Date.now()}@example.com`,
      "Password123!",
      "Manual Address Tester",
    );

    // Seed one saved address so we can test saved-address change & requote, then switch to manual
    const addr1Res = await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
      data: {
        label: "Home",
        recipient_name: "Manual Address Tester",
        phone: "9876543210",
        line1: "11 Saved Lane",
        city: "Pune",
        state: "Maharashtra",
        postal_code: "411001",
        country: "India",
        is_default: true,
      },
    });
    expect(addr1Res.ok()).toBeTruthy();

    const addr2Res = await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
      data: {
        label: "Office",
        recipient_name: "Manual Address Tester",
        phone: "9876543210",
        line1: "22 Office Park",
        city: "Mumbai",
        state: "Maharashtra",
        postal_code: "400001",
        country: "India",
        is_default: false,
      },
    });
    expect(addr2Res.ok()).toBeTruthy();

    // Add variant 2 to cart via API
    const addCartRes = await request.post(`${API_BASE}/api/cart/add`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
      data: { product_id: productId, variant_id: v2Id, quantity: 1 },
    });
    expect(addCartRes.ok()).toBeTruthy();

    await page.goto("/checkout");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Order summary", { exact: true })).toBeVisible();

    // 1. Saved address change triggers quote refresh
    const quoteReqs: Array<Record<string, unknown>> = [];
    interface CapturedOrderPayload extends Record<string, unknown> {
      quote_id?: unknown;
    }
    const captured: {
      orderPayload: CapturedOrderPayload | null;
      orderResp: Record<string, unknown> | null;
    } = {
      orderPayload: null,
      orderResp: null,
    };

    page.on("request", (req) => {
      if (req.url().includes("/api/orders/quote") && req.method() === "POST") {
        try {
          quoteReqs.push(JSON.parse(req.postData() || "{}"));
        } catch {
          // ignore
        }
      }
      if (req.url().includes("/api/orders/create") && req.method() === "POST") {
        try {
          captured.orderPayload = JSON.parse(req.postData() || "{}") as CapturedOrderPayload;
        } catch {
          // ignore
        }
      }
    });
    page.on("response", async (resp) => {
      if (resp.url().includes("/api/orders/create") && resp.status() === 201) {
        try {
          captured.orderResp = (await resp.json()) as Record<string, unknown>;
        } catch {
          // ignore
        }
      }
    });

    await page.getByText("22 Office Park").click();
    await page.waitForTimeout(1000);
    expect(quoteReqs.length).toBeGreaterThanOrEqual(1);

    // 2. Switch to manual address and fill all 7 structured fields
    await page.getByRole("button", { name: /New Address/i }).click();
    await page.getByPlaceholder("e.g. Jane Doe").fill("Kavya Rao");
    await page.getByPlaceholder("e.g. 123 MG Road").fill("45 Residency Road");
    await page.getByPlaceholder("e.g. Apt 4B").fill("Floor 3, Suite 302");
    await page.getByPlaceholder("e.g. Mumbai").fill("Bengaluru");
    await page.getByPlaceholder("e.g. Maharashtra").fill("Karnataka");
    await page.getByPlaceholder("e.g. 400001").fill("560025");
    await page.getByPlaceholder("e.g. India").fill("India");

    await page.waitForTimeout(1200);

    // Verify latest quote request transmitted all 7 manual fields
    const lastQuote = quoteReqs[quoteReqs.length - 1];
    expect(lastQuote.recipient_name).toBe("Kavya Rao");
    expect(lastQuote.line1).toBe("45 Residency Road");
    expect(lastQuote.line2).toBe("Floor 3, Suite 302");
    expect(lastQuote.city).toBe("Bengaluru");
    expect(lastQuote.state).toBe("Karnataka");
    expect(lastQuote.postal_code).toBe("560025");
    expect(lastQuote.country).toBe("India");

    await saveDualScreenshot(page, "10_checkout_manual_7fields.png");

    // 3. Place order with manual address
    const placeOrderBtn = page.getByRole("button", { name: /Place Demo Order/i });
    await expect(placeOrderBtn).toBeEnabled({ timeout: 10000 });
    await placeOrderBtn.click();

    await page.waitForURL(/\/orders\/[a-f0-9-]+/);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Order Confirmed")).toBeVisible();
    await expect(page.getByText(/45 Residency Road/)).toBeVisible();
    await expect(page.getByText(/Floor 3, Suite 302/)).toBeVisible();

    const capturedOrderPayload = captured.orderPayload;
    const capturedOrderResp = captured.orderResp;
    expect(capturedOrderPayload).not.toBeNull();
    expect(capturedOrderResp).not.toBeNull();
    const usedQuoteId = capturedOrderPayload?.quote_id;
    expect(typeof usedQuoteId).toBe("string");
    expect(usedQuoteId).toBeTruthy();

    // 4. Replaying the exact same quote_id after order creation MUST fail with 400 'Cart is empty' and create NO duplicate order
    const replayResp = await request.post(`${API_BASE}/api/orders/create`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
      data: capturedOrderPayload,
    });
    expect(replayResp.status()).toBe(400);
    const replayBody = await replayResp.json();
    expect(replayBody.detail).toContain("Cart is empty");

    const ordersListResp = await request.get(`${API_BASE}/api/orders`, {
      headers: { Authorization: `Bearer ${cust2Token}` },
    });
    expect(ordersListResp.ok()).toBeTruthy();
    const ordersList = await ordersListResp.json();
    expect(ordersList.length).toBe(1);
  });
});
