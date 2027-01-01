import { test, expect } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";
import { loginViaAPI, registerViaAPI } from "./helpers";

const API_BASE = process.env.API_BASE || "http://localhost:8000";
const SHOT_DIR = path.resolve(
  process.cwd(),
  "..",
  "docs",
  "reports",
  "screenshots",
  "commerce_workflows",
);
const VIEWPORTS = [360, 375, 390, 430, 768, 1024, 1280, 1440, 1912];

test.describe("Consolidated Commerce Workflow Fixes & UX Completion", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test("seller optional image creation, separate buyer/seller addresses, fulfilment pickup snapshot, checkout confirmation, receipt preview & auth, and 9-viewport overflow check", async ({
    page,
    request,
    browser,
  }) => {
    test.setTimeout(180000);
    const ts = Date.now();

    // Admin login to look up valid categories
    const adminLogin = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    expect(adminLogin.ok()).toBeTruthy();
    const cats = (await (await request.get(`${API_BASE}/api/categories`)).json()) as Array<{
      id: string;
      name: string;
    }>;
    const cat = cats.find((c) => c.name === "Clothing") ?? cats[0];

    // 1. Register Seller A & Seller B
    const sellerAToken = await registerViaAPI(
      page,
      `wf.seller.a.${ts}@example.com`,
      "Workflow123!",
      "WF Seller A",
      "seller",
    );
    const sellerBCtx = await browser.newContext();
    const sellerBPage = await sellerBCtx.newPage();
    const sellerBToken = await registerViaAPI(
      sellerBPage,
      `wf.seller.b.${ts}@example.com`,
      "Workflow123!",
      "WF Seller B",
      "seller",
    );

    // 2. Seller creates a product WITHOUT a cover image via UI form
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/seller/products", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /New product/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator('input[name="name"]').fill(`No Image Draft ${ts}`);
    await dialog
      .locator('textarea[name="description"]')
      .fill("Authentic product created with blank optional cover image URL.");
    await dialog.locator('input[name="price"]').fill("899");
    await dialog.locator('input[name="stock"]').fill("12");
    await dialog.locator("#cover-image-url").fill("");
    await expect(dialog.getByText(/No cover image set/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "seller_product_no_image_form.png") });
    // Choose category via TaxonomyField button/select
    const catBtn = dialog.getByRole("combobox").first();
    await catBtn.click();
    await page.getByRole("option", { name: cat.name }).first().click();
    await dialog.getByRole("button", { name: /Create|Save/i }).click();
    await expect(page.getByText(`No Image Draft ${ts}`)).toBeVisible({ timeout: 10000 });

    // 3. Seller creates a product WITH a cover image via API (fast + deterministic for checkout/PDP/compare)
    const prodWithImgRes = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${sellerAToken}` },
      data: {
        name: `WF Oxford Shirt ${ts}`,
        description: "Crisp cotton Oxford shirt for commerce workflow verification.",
        price: "1499.00",
        mrp: "2499.00",
        stock: 20,
        sku: `WF-OX-${ts}`,
        category_id: cat.id,
        image_url: "/images/products/fashion/shirt-oxford.svg",
        specifications: JSON.stringify({
          Material: "100% Cotton",
          Fit: "Tailored",
          Warranty: "6 months stitching warranty",
          Color: "Royal Blue",
          Origin: "India",
          Weight: "320 g",
          Sleeve: "Full Sleeve",
          Collar: "Button-Down",
        }),
      },
    });
    expect(prodWithImgRes.ok()).toBeTruthy();
    const prodWithImg = (await prodWithImgRes.json()) as { id: string; name: string };

    // 4. Seller adds MULTIPLE pickup/dispatch addresses & switches default
    await page.goto("/seller/addresses", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Add Pickup Address/i }).click();
    await page.locator("#pickup-label").fill("Main Warehouse");
    await page.locator("#pickup-contact").fill("Seller A Logistics");
    await page.locator("#pickup-phone").fill("9876543210");
    await page.locator("#pickup-line1").fill("10 Industrial Park");
    await page.locator("#pickup-city").fill("Bengaluru");
    await page.locator("#pickup-state").fill("Karnataka");
    await page.locator("#pickup-postal").fill("560001");
    await page.locator("#pickup-country").fill("India");
    await page.getByRole("button", { name: /Save address/i }).click();
    await expect(page.getByText("Main Warehouse")).toBeVisible({ timeout: 10000 });

    await page.getByRole("button", { name: /Add Pickup Address/i }).click();
    await page.locator("#pickup-label").fill("City Dispatch Store");
    await page.locator("#pickup-contact").fill("Seller A Store");
    await page.locator("#pickup-phone").fill("9876500000");
    await page.locator("#pickup-line1").fill("55 MG Road");
    await page.locator("#pickup-city").fill("Bengaluru");
    await page.locator("#pickup-state").fill("Karnataka");
    await page.locator("#pickup-postal").fill("560002");
    await page.locator("#pickup-country").fill("India");
    await page.getByRole("button", { name: /Save address/i }).click();
    await expect(page.getByText("City Dispatch Store")).toBeVisible({ timeout: 10000 });

    // Switch default to City Dispatch Store
    await page
      .getByRole("button", { name: /Set default/i })
      .first()
      .click();
    await expect(page.getByText(/Default pickup location updated/i)).toBeVisible({
      timeout: 10000,
    });
    await page.screenshot({ path: path.join(SHOT_DIR, "seller_pickup_addresses.png") });

    // Verify Seller B CANNOT access Seller A's pickup addresses
    const sellerAAddrs = (await (
      await request.get(`${API_BASE}/api/seller/pickup-addresses`, {
        headers: { Authorization: `Bearer ${sellerAToken}` },
      })
    ).json()) as Array<{ id: string; label: string }>;
    expect(sellerAAddrs.length).toBe(2);
    expect(
      (
        await request.put(`${API_BASE}/api/seller/pickup-addresses/${sellerAAddrs[0].id}`, {
          headers: { Authorization: `Bearer ${sellerBToken}` },
          data: { label: "Unauthorized" },
        })
      ).status(),
    ).toBe(404);
    await sellerBCtx.close();

    // 5. Customer registers, adds MULTIPLE buyer delivery addresses, completes checkout
    const custCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const custPage = await custCtx.newPage();
    const custToken = await registerViaAPI(
      custPage,
      `wf.cust.${ts}@example.com`,
      "Workflow123!",
      "WF Buyer One",
      "customer",
    );

    // Add 2 buyer delivery addresses via API & inspect Address Book UI
    for (const [label, line1, postal, isDefault] of [
      ["Home", "12 Park Avenue", "400001", true],
      ["Work", "88 Tech Tower", "400051", false],
    ] as const) {
      const r = await request.post(`${API_BASE}/api/addresses`, {
        headers: { Authorization: `Bearer ${custToken}` },
        data: {
          label,
          recipient_name: "WF Buyer One",
          phone: "9988776655",
          line1,
          city: "Mumbai",
          state: "Maharashtra",
          postal_code: postal,
          country: "India",
          is_default: isDefault,
        },
      });
      expect(r.ok()).toBeTruthy();
    }
    await custPage.goto("/account/addresses", { waitUntil: "networkidle" });
    await expect(custPage.getByText(/Buyer Delivery Address Book/i)).toBeVisible();
    await expect(custPage.getByText("12 Park Avenue")).toBeVisible();
    await expect(custPage.getByText("88 Tech Tower")).toBeVisible();
    await custPage.screenshot({ path: path.join(SHOT_DIR, "customer_address_book.png") });

    // 6. Inspect redesigned PDP specs tabs + Compare button
    await custPage.goto(`/products/${prodWithImg.id}`, { waitUntil: "networkidle" });
    await expect(custPage.getByRole("tab", { name: "Specifications" })).toBeVisible();
    await expect(custPage.getByRole("tab", { name: "Warranty" })).toBeVisible();
    await expect(custPage.getByRole("tab", { name: "Manufacturer Info" })).toBeVisible();
    await custPage.getByRole("tab", { name: "Specifications" }).scrollIntoViewIfNeeded();
    await custPage.waitForTimeout(350);
    await custPage.screenshot({ path: path.join(SHOT_DIR, "pdp_redesigned_specs.png") });
    await custPage.setViewportSize({ width: 390, height: 844 });
    await custPage.waitForTimeout(200);
    await custPage.screenshot({ path: path.join(SHOT_DIR, "pdp_390x844.png") });
    await custPage.setViewportSize({ width: 1440, height: 900 });

    // Add to cart & place demo order
    await custPage
      .getByRole("button", { name: /Add to cart/i })
      .first()
      .click();
    await expect(custPage.getByText(/Added to cart/i).first()).toBeVisible({ timeout: 10000 });
    await custPage.goto("/checkout", { waitUntil: "networkidle" });
    await expect(custPage.getByText(/Place Demo Order/i)).toBeVisible({ timeout: 10000 });
    await custPage.getByRole("button", { name: /Place Demo Order/i }).click();
    await expect(custPage).toHaveURL(/\/orders\//, { timeout: 15000 });
    await expect(custPage.getByRole("heading", { name: /Order #/i })).toBeVisible({
      timeout: 15000,
    });
    await custPage.waitForTimeout(350);
    const orderUrl = custPage.url();
    const orderId = orderUrl.split("/orders/")[1].split("?")[0];

    await custPage.screenshot({ path: path.join(SHOT_DIR, "order_confirmation_desktop.png") });

    // 7. Check 9-viewport overflow on Order Confirmation
    for (const width of VIEWPORTS) {
      await custPage.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await custPage.waitForTimeout(150);
      const ov = await custPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(ov, `Order confirmation overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
    await custPage.setViewportSize({ width: 390, height: 844 });
    await custPage.screenshot({ path: path.join(SHOT_DIR, "order_confirmation_390x844.png") });

    // 8. Open Receipt Preview (NO 404!), stub window.print, verify Print & Download PDF, check 9 viewports
    await custPage.setViewportSize({ width: 1440, height: 900 });
    const receiptLink = custPage.getByRole("link", { name: /View Demo Order Receipt/i });
    await expect(receiptLink).toHaveAttribute("href", `/orders/${orderId}/receipt`);
    await custPage.goto(`/orders/${orderId}/receipt`, { waitUntil: "networkidle" });
    await expect(custPage.getByText(/DEMO \/ SIMULATED ORDER RECEIPT/i)).toBeVisible();
    await expect(custPage.getByText(prodWithImg.name).first()).toBeVisible();
    await custPage.evaluate(() => {
      (window as unknown as { __printed?: number }).__printed = 0;
      window.print = () => {
        (window as unknown as { __printed: number }).__printed += 1;
      };
    });
    await custPage.getByRole("button", { name: /^Print$/i }).click();
    expect(
      await custPage.evaluate(() => (window as unknown as { __printed: number }).__printed),
    ).toBe(1);
    const [pdfDownload] = await Promise.all([
      custPage.waitForEvent("download"),
      custPage.getByRole("button", { name: /Download PDF/i }).click(),
    ]);
    expect(pdfDownload.suggestedFilename()).toMatch(/\.pdf$/i);
    const dlPath = await pdfDownload.path();
    expect(dlPath).toBeTruthy();
    const dlBytes = fs.readFileSync(dlPath!);
    expect(dlBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(dlBytes.length).toBeGreaterThan(1000);
    await custPage.screenshot({ path: path.join(SHOT_DIR, "receipt_preview_desktop.png") });

    for (const width of VIEWPORTS) {
      await custPage.setViewportSize({ width, height: width < 768 ? 844 : 900 });
      await custPage.waitForTimeout(150);
      const ov = await custPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(ov, `Receipt preview overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
    await custPage.setViewportSize({ width: 390, height: 844 });
    await custPage.screenshot({ path: path.join(SHOT_DIR, "receipt_preview_390x844.png") });

    // 9. Unauthorized customer CANNOT view receipt
    const otherCtx = await browser.newContext();
    const otherPage = await otherCtx.newPage();
    await registerViaAPI(
      otherPage,
      `wf.other.${ts}@example.com`,
      "Workflow123!",
      "WF Other Buyer",
      "customer",
    );
    await otherPage.goto(`/orders/${orderId}/receipt`, { waitUntil: "networkidle" });
    await expect(otherPage.getByRole("heading", { name: /Receipt unavailable/i })).toBeVisible();
    await otherCtx.close();

    // 10. Seller selects pickup location on /seller/orders when fulfilling
    await page.goto("/seller/orders", { waitUntil: "networkidle" });
    await expect(page.getByText(`#${orderId.slice(0, 8)}`)).toBeVisible({ timeout: 10000 });
    await page
      .getByRole("button", { name: /Mark (confirmed|processing)/i })
      .first()
      .click();
    await expect(page.getByText(/Pickup location snapshot/i).first()).toBeVisible({
      timeout: 10000,
    });

    // 11. Compare workspace: select 1st product, select 2nd product, inspect matrix, replace/remove, enforce 4-max
    await custPage.setViewportSize({ width: 1440, height: 900 });
    await custPage.goto("/compare", { waitUntil: "networkidle" });
    await custPage.evaluate(() => localStorage.removeItem("shopsphere.compare_ids"));
    await custPage.reload({ waitUntil: "networkidle" });
    await expect(custPage.getByText(/Position 1 — Select first product/i)).toBeVisible();
    await expect(custPage.getByText(/Position 2 — Select second product/i)).toBeVisible();

    await custPage
      .getByRole("button", { name: /Select Product/i })
      .first()
      .click();
    const picker1 = custPage.getByRole("dialog");
    await expect(picker1).toBeVisible();
    await picker1.locator('input[aria-label="Search products to compare"]').fill(prodWithImg.name);
    await custPage.waitForTimeout(500);
    await picker1
      .getByRole("button", { name: new RegExp(prodWithImg.name) })
      .first()
      .click();
    await expect(custPage.getByText(prodWithImg.name).first()).toBeVisible();

    await custPage
      .getByRole("button", { name: /Select Product/i })
      .first()
      .click();
    const picker2 = custPage.getByRole("dialog");
    await expect(picker2).toBeVisible();
    await picker2.getByRole("button").filter({ hasText: /₹/ }).nth(1).click();
    await expect(custPage.getByText(/Side-by-Side Comparison Matrix/i)).toBeVisible({
      timeout: 10000,
    });
    await expect(custPage.getByRole("dialog")).toHaveCount(0);
    await custPage.waitForTimeout(450);
    await custPage.screenshot({ path: path.join(SHOT_DIR, "compare_two_products.png") });
    await custPage.setViewportSize({ width: 390, height: 844 });
    await custPage.waitForTimeout(200);
    const cmpOv = await custPage.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(
      cmpOv,
      "Compare page must not cause document-level overflow at 390px",
    ).toBeLessThanOrEqual(1);
    await custPage.screenshot({ path: path.join(SHOT_DIR, "compare_390x844.png") });

    // Remove and confirm matrix disappears
    await custPage.setViewportSize({ width: 1440, height: 900 });
    await custPage
      .getByRole("button", { name: new RegExp(`Remove ${prodWithImg.name} from comparison`) })
      .click();
    await expect(custPage.getByText(/Select at least/i)).toBeVisible();

    // Enforce max 4 items in localStorage/UI guard
    const prodList = (await (await request.get(`${API_BASE}/api/products?limit=6`)).json()) as {
      items: Array<{ id: string }>;
    };
    if (prodList.items.length >= 5) {
      await custPage.evaluate(
        (fiveIds) => {
          localStorage.setItem("shopsphere.compare_ids", JSON.stringify(fiveIds.slice(0, 4)));
        },
        prodList.items.map((i) => i.id),
      );
      await custPage.reload({ waitUntil: "networkidle" });
      await expect(custPage.getByText(/Comparing 4 of 4 products/i)).toBeVisible();
      await expect(custPage.getByRole("button", { name: /Add product/i })).toHaveCount(0);
    }

    await custCtx.close();
  });
});
