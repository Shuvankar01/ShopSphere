import { test, expect } from "@playwright/test";
import { registerViaAPI } from "./helpers";
import * as fs from "fs";
import * as path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Phase 20G.2 — Customer Address Book & Delivery Destination Management", () => {
  const resultsDir = path.resolve(process.cwd(), "test-results");
  const reportsDir = path.resolve(process.cwd(), "../docs/reports/screenshots");

  const saveDualScreenshot = async (page: import("@playwright/test").Page, filename: string) => {
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
    await page.screenshot({ path: path.join(resultsDir, filename), fullPage: false });
    await page.screenshot({ path: path.join(reportsDir, filename), fullPage: false });
  };

  test("complete address book lifecycle, default policy, checkout quote invalidation, snapshot immutability, and responsive viewports", async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);

    const ts = Date.now();

    // Admin creates a test product for checkout verification
    const adminLogin = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    expect(adminLogin.ok()).toBeTruthy();
    const adminToken = (await adminLogin.json()).access_token;

    const cats = await (await request.get(`${API_BASE}/api/categories`)).json();
    const catId = cats[0]?.id;

    const prodResp = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: `Address Book Test Item ${ts}`,
        description: "Test product for Phase 20G.2 address book and checkout integration",
        price: "499.00",
        stock: 20,
        category_id: catId,
      },
    });
    expect(prodResp.ok()).toBeTruthy();
    const productId = (await prodResp.json()).id;

    // Register Customer A and Customer B (for unauthorized ownership verification)
    const custBEmail = `addr.b.${ts}@example.com`;
    const custBReg = await request.post(`${API_BASE}/api/auth/register`, {
      data: {
        full_name: "Customer B",
        email: custBEmail,
        password: "Password123!",
        role: "customer",
      },
    });
    expect(custBReg.ok()).toBeTruthy();
    const tokenB = (await custBReg.json()).access_token;

    const tokenA = await registerViaAPI(
      page,
      `addr.a.${ts}@example.com`,
      "Password123!",
      "Asha Nair",
    );

    // Seed initial single default address
    const addr1Res = await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: {
        label: "Home",
        recipient_name: "Asha Nair",
        phone: "9876543210",
        line1: "100 Original Home St",
        line2: "Flat 2B",
        city: "Kochi",
        state: "Kerala",
        postal_code: "682001",
        country: "India",
        is_default: true,
      },
    });
    expect(addr1Res.ok()).toBeTruthy();
    const addr1 = await addr1Res.json();

    // Unauthorized access check: Customer B cannot access, edit, set-default, or delete Customer A's address
    expect(
      (
        await request.get(`${API_BASE}/api/addresses/${addr1.id}`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.put(`${API_BASE}/api/addresses/${addr1.id}`, {
          headers: { Authorization: `Bearer ${tokenB}` },
          data: { line1: "Tampered" },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.put(`${API_BASE}/api/addresses/${addr1.id}/default`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.delete(`${API_BASE}/api/addresses/${addr1.id}`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        })
      ).status(),
    ).toBe(404);

    // 1. Desktop Address Book with single default address (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/account/addresses");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Address Book" })).toBeVisible();
    await expect(page.getByText("100 Original Home St")).toBeVisible();
    await saveDualScreenshot(page, "20g2_desktop_single_default.png");

    // 2. Open Add Address form & create a second address
    await page.getByRole("button", { name: /Add new address/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await saveDualScreenshot(page, "20g2_add_address_form.png");

    await page.getByLabel(/Address label/i).fill("Work");
    await page.getByLabel(/Recipient full name/i).fill("Asha Nair");
    await page.getByLabel(/Address line 1/i).fill("220 Tech Park Blvd");
    await page.getByLabel(/Address line 2/i).fill("Floor 4");
    await page.getByLabel(/City/i).fill("Kochi");
    await page.getByLabel(/State/i).fill("Kerala");
    await page.getByLabel(/Postal code/i).fill("682030");
    await page.getByLabel(/Country/i).fill("India");
    await page.getByRole("button", { name: /Save address/i }).click();

    await expect(page.getByText("220 Tech Park Blvd")).toBeVisible();
    await expect(page.getByText("2 saved addresses")).toBeVisible();
    await saveDualScreenshot(page, "20g2_desktop_multiple_addresses.png");

    // 3. Set new address as default & verify server-confirmed Default badge
    await page.getByRole("button", { name: /Set as default/i }).click();
    await expect(page.getByText("Default delivery address updated.")).toBeVisible();
    await saveDualScreenshot(page, "20g2_default_address_state.png");

    // Verify default address policy: default address Delete button is disabled while 2 addresses exist
    const deleteBtns = page.getByRole("button", { name: "Delete" });
    await expect(deleteBtns.first()).toBeDisabled();

    // 4. Add item to cart and obtain a checkout quote bound to addr1 BEFORE editing addr1
    await request.post(`${API_BASE}/api/cart/add`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { product_id: productId, quantity: 1 },
    });
    const staleQuoteRes = await request.post(`${API_BASE}/api/orders/quote`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { shipping_method: "standard", shipping_address_id: addr1.id },
    });
    expect(staleQuoteRes.ok()).toBeTruthy();
    const staleQuoteId = (await staleQuoteRes.json()).quote_id;

    // 5. Edit addr1 via UI -> invalidates the pre-edit checkout quote
    const editButtons = page.getByRole("button", { name: "Edit" });
    await editButtons.nth(1).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByLabel(/Address line 1/i).fill("105 Updated Home St");
    await saveDualScreenshot(page, "20g2_edit_address_form.png");
    await page.getByRole("button", { name: /Save changes/i }).click();
    await expect(page.getByText("105 Updated Home St")).toBeVisible();

    // Stale quote against addr1 MUST be rejected by backend
    const rejectedOrder = await request.post(`${API_BASE}/api/orders/create`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: {
        shipping_address_id: addr1.id,
        shipping_method: "standard",
        payment_method: "card",
        quote_id: staleQuoteId,
      },
    });
    expect(rejectedOrder.status()).toBe(400);

    // 6. Return to checkout, verify updated saved address & fresh quote, and place order
    await page.goto("/checkout");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("220 Tech Park Blvd")).toBeVisible();
    await expect(page.getByText("105 Updated Home St")).toBeVisible();
    await expect(page.getByText("Order summary", { exact: true })).toBeVisible();
    await saveDualScreenshot(page, "20g2_checkout_after_address_update.png");

    await page.getByRole("button", { name: /Place Demo Order/i }).click();
    await page.waitForURL(/\/orders\/[a-f0-9-]+/);
    await page.waitForLoadState("networkidle");
    const orderUrl = page.url();
    const orderId = orderUrl.split("/orders/")[1];
    await expect(page.getByText("220 Tech Park Blvd")).toBeVisible();

    // 7. Return to Address Book, open delete confirmation dialog for non-default addr1, and delete it
    await page.goto("/account/addresses");
    await page.waitForLoadState("networkidle");

    // Check all 7 responsive viewports for horizontal overflow
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1280, height: 900 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 375, height: 812 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow, `Overflow at ${vp.width}x${vp.height}`).toBe(false);
    }

    // Mobile screenshots (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await saveDualScreenshot(page, "20g2_mobile_address_book.png");

    await page.getByRole("button", { name: /Add new address/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await saveDualScreenshot(page, "20g2_mobile_add_edit_form.png");
    await page.getByRole("button", { name: "Cancel" }).click();

    // Desktop delete confirmation screenshot & delete non-default address
    await page.setViewportSize({ width: 1280, height: 900 });
    const nonDefaultDeleteBtn = page.getByRole("button", { name: "Delete" }).nth(1);
    await nonDefaultDeleteBtn.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("105 Updated Home St, Kochi 682001")).toBeVisible();
    await saveDualScreenshot(page, "20g2_delete_confirmation_dialog.png");
    await page.getByRole("button", { name: /Delete address/i }).click();

    await expect(page.getByText("1 saved address")).toBeVisible();

    // 8. Verify deleted address is no longer selectable at checkout and historical order snapshot is unchanged
    await request.post(`${API_BASE}/api/cart/add`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { product_id: productId, quantity: 1 },
    });
    await page.goto("/checkout");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("105 Updated Home St")).toHaveCount(0);

    const histOrder = await (
      await request.get(`${API_BASE}/api/orders/${orderId}`, {
        headers: { Authorization: `Bearer ${tokenA}` },
      })
    ).json();
    expect(histOrder.shipping_address_snapshot).toContain("220 Tech Park Blvd");
  });
});
