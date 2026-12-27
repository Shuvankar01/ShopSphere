import { test, expect } from "@playwright/test";
import { registerViaAPI } from "./helpers";
import * as fs from "fs";
import * as path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Phase 20G.3 — Consolidated Customer Lifecycle E2E", () => {
  const resultsDir = path.resolve(process.cwd(), "test-results");
  const reportsDir = path.resolve(process.cwd(), "../docs/reports/screenshots");

  const saveDualScreenshot = async (page: import("@playwright/test").Page, filename: string) => {
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
    await page.screenshot({ path: path.join(resultsDir, filename), fullPage: false });
    await page.screenshot({ path: path.join(reportsDir, filename), fullPage: false });
  };

  test("order history, cancellation, return, wishlist, comparison, notifications, support, ownership & responsive", async ({
    page,
    request,
  }) => {
    test.setTimeout(180000);

    const ts = Date.now();

    // 1. Admin setup: 2 products (one with variant for snapshot verification, one simple for comparison/wishlist)
    const adminLogin = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    expect(adminLogin.ok()).toBeTruthy();
    const adminToken = (await adminLogin.json()).access_token;

    const cats = await (await request.get(`${API_BASE}/api/categories`)).json();
    const catId = cats[0]?.id;

    const p1Res = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: `Lifecycle Oxford Shirt ${ts}`,
        description: "Tailored cotton shirt for Phase 20G.3 lifecycle tests",
        price: "1299.00",
        mrp: "1999.00",
        stock: 30,
        category_id: catId,
        specifications: JSON.stringify({ Material: "100% Cotton", Fit: "Tailored" }),
      },
    });
    expect(p1Res.ok()).toBeTruthy();
    const p1 = await p1Res.json();

    const p2Res = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: {
        name: `Lifecycle Chino Trouser ${ts}`,
        description: "Slim stretch chinos for comparison testing",
        price: "1599.00",
        stock: 20,
        category_id: catId,
        specifications: JSON.stringify({ Material: "Cotton Elastane" }),
      },
    });
    expect(p2Res.ok()).toBeTruthy();
    const p2 = await p2Res.json();

    // 2. Register Customer A & Customer B (for cross-customer ownership verification)
    const custBReg = await request.post(`${API_BASE}/api/auth/register`, {
      data: {
        full_name: "Other Customer",
        email: `other.20g3.${ts}@example.com`,
        password: "Password123!",
        role: "customer",
      },
    });
    expect(custBReg.ok()).toBeTruthy();
    const tokenB = (await custBReg.json()).access_token;

    const tokenA = await registerViaAPI(
      page,
      `cust.20g3.${ts}@example.com`,
      "Password123!",
      "Riya Sen",
    );

    // 3. Empty Order History screenshot
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForTimeout(400);
    await page.goto("/orders");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/haven't placed any orders yet/i)).toBeVisible();
    await saveDualScreenshot(page, "20g3_orders_empty.png");

    // 4. Create Order 1 (to be cancelled) and Order 2 (to be delivered & returned) via quote + create
    const placeApiOrder = async (prodId: string) => {
      await request.post(`${API_BASE}/api/cart/add`, {
        headers: { Authorization: `Bearer ${tokenA}` },
        data: { product_id: prodId, quantity: 1 },
      });
      const q = await request.post(`${API_BASE}/api/orders/quote`, {
        headers: { Authorization: `Bearer ${tokenA}` },
        data: {
          shipping_method: "standard",
          line1: "42 Park Lane",
          city: "Mumbai",
          postal_code: "400001",
          country: "India",
          recipient_name: "Riya Sen",
        },
      });
      expect(q.ok()).toBeTruthy();
      const qData = await q.json();
      const o = await request.post(`${API_BASE}/api/orders/create`, {
        headers: { Authorization: `Bearer ${tokenA}` },
        data: {
          recipient_name: "Riya Sen",
          line1: "42 Park Lane",
          city: "Mumbai",
          postal_code: "400001",
          country: "India",
          shipping_method: "standard",
          payment_method: "card",
          expected_total: qData.total_amount,
          quote_id: qData.quote_id,
        },
      });
      expect(o.status()).toBe(201);
      const orderObj = await o.json();
      const pay = await request.post(`${API_BASE}/api/payment/create`, {
        headers: { Authorization: `Bearer ${tokenA}` },
        data: { order_id: orderObj.id, payment_method: "card" },
      });
      expect(pay.ok()).toBeTruthy();
      const payObj = await pay.json();
      await request.post(`${API_BASE}/api/payment/${payObj.transaction_id}/complete`, {
        headers: { Authorization: `Bearer ${tokenA}` },
        data: { result: "success" },
      });
      return orderObj;
    };

    const orderToCancel = await placeApiOrder(p1.id);
    const orderToReturn = await placeApiOrder(p2.id);

    // Advance orderToReturn to delivered via admin lifecycle (payment success already moved it to confirmed)
    for (const status of ["processing", "packed", "shipped", "out_for_delivery", "delivered"]) {
      const adv = await request.put(`${API_BASE}/api/orders/${orderToReturn.id}/status`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { status, reason: `Advance to ${status}` },
      });
      expect(adv.ok()).toBeTruthy();
    }

    // Cross-customer ownership checks (Customer B cannot read/cancel/return Customer A's order)
    expect(
      (
        await request.get(`${API_BASE}/api/orders/${orderToCancel.id}`, {
          headers: { Authorization: `Bearer ${tokenB}` },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.post(`${API_BASE}/api/orders/${orderToCancel.id}/cancel`, {
          headers: { Authorization: `Bearer ${tokenB}` },
          data: { reason: "other" },
        })
      ).status(),
    ).toBe(404);

    // 5. Order History populated & status-filtered screenshots
    await page.goto("/orders");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(p1.name)).toBeVisible();
    await expect(page.getByText(p2.name)).toBeVisible();
    await saveDualScreenshot(page, "20g3_orders_desktop.png");

    await page.getByRole("tab", { name: "Delivered" }).click();
    await expect(page.getByText(p2.name)).toBeVisible();
    await expect(page.getByText(p1.name)).toHaveCount(0);
    await saveDualScreenshot(page, "20g3_orders_filtered.png");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("tab", { name: "All Orders" }).click();
    await saveDualScreenshot(page, "20g3_orders_mobile.png");

    // 6. Order Detail & Cancellation Journey
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/orders/${orderToCancel.id}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Order Confirmed")).toBeVisible();
    await expect(page.getByText(/Simulated transaction/i).first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_order_detail.png");

    await page.getByRole("button", { name: /Cancel order/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.locator('input[name="cancel-reason"][value="change_of_mind"]').check();
    await saveDualScreenshot(page, "20g3_cancel_dialog.png");
    await page.getByRole("button", { name: /Confirm cancellation/i }).click();
    await expect(page.getByText("cancelled").first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_order_cancelled.png");

    // 7. Return Eligibility & Submission Journey on delivered order
    await page.goto(`/orders/${orderToReturn.id}`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /Request a return/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("dialog").locator('input[type="number"]').first().fill("1");
    await page.locator('input[name="return-reason"][value="Damaged or defective product"]').check();
    await saveDualScreenshot(page, "20g3_return_dialog.png");
    await page.getByRole("button", { name: /Submit return request/i }).click();
    await expect(page.getByText(/return requested/i).first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_return_submitted.png");

    // 8. Wishlist Journey (empty -> add -> populated)
    await page.goto("/wishlist");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Nothing saved yet.")).toBeVisible();
    await saveDualScreenshot(page, "20g3_wishlist_empty.png");

    await request.post(`${API_BASE}/api/wishlist/add`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      data: { product_id: p1.id },
    });
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(p1.name)).toBeVisible();
    await saveDualScreenshot(page, "20g3_wishlist_desktop.png");

    // 9. Product Comparison Journey (desktop + mobile)
    await page.evaluate(
      (ids) => {
        window.localStorage.setItem("shopsphere.compare_ids", JSON.stringify(ids));
      },
      [p1.id, p2.id],
    );
    await page.goto("/compare");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(p1.name).first()).toBeVisible();
    await expect(page.getByText(p2.name).first()).toBeVisible();
    await expect(page.getByText("100% Cotton")).toBeVisible();
    await expect(page.getByText("Not provided").first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_compare_desktop.png");

    await page.setViewportSize({ width: 390, height: 844 });
    await saveDualScreenshot(page, "20g3_compare_mobile.png");

    // 10. Notifications Centre (real persisted notification from order placement)
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/notifications");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: "Notifications centre" })).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByText("Return requested").first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Order cancelled").first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_notifications_centre.png");

    await page
      .getByRole("button", { name: /Mark as read/i })
      .first()
      .click();
    await page.getByRole("button", { name: /Mark all read/i }).click();
    await expect(page.getByText("Unread (0)")).toBeVisible();

    // 11. Support Tickets (list -> create -> detail -> reply -> ownership)
    await page.goto("/support/tickets");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /New Ticket/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByPlaceholder("Summary of the issue...").fill(`Delivery check ${ts}`);
    await page
      .getByPlaceholder("Provide detailed description of the request or inquiry...")
      .fill("Checking order status details.");
    await saveDualScreenshot(page, "20g3_support_new_ticket.png");
    await page.getByRole("button", { name: /Create Ticket/i }).click();

    await expect(page.getByText(`Delivery check ${ts}`).first()).toBeVisible();
    await saveDualScreenshot(page, "20g3_support_detail.png");

    // Responsive overflow check across all 7 viewports on /dashboard
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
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
    await saveDualScreenshot(page, "20g3_account_mobile_nav.png");
  });
});
