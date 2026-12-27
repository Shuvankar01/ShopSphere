import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";
const SHOT_DIR = path.resolve(process.cwd(), "../docs/reports/screenshots/master_completion");

// Minimal valid 120x80 PNG buffer for KYC document verification test
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("Master Auth, Onboarding, Profile Phone, Admin Review, Footer & Receipt PDF Completion", () => {
  test.setTimeout(120_000);

  test("complete journeys and 25-screenshot evidence suite", async ({ page, request }) => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
    const ts = Date.now();
    const pass = "MasterTest123!";
    const custEmail = `master_cust_${ts}@example.com`;
    const applicantEmail = `master_seller_${ts}@example.com`;
    const rejectedEmail = `master_rejected_${ts}@example.com`;
    const otherCustEmail = `master_other_${ts}@example.com`;

    // Helper: set auth tokens in browser localStorage
    const setSession = async (access: string, refresh?: string) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.evaluate(
        ({ a, r }) => {
          localStorage.setItem("shopsphere.access", a);
          if (r) localStorage.setItem("shopsphere.refresh", r);
          else localStorage.removeItem("shopsphere.refresh");
        },
        { a: access, r: refresh },
      );
    };

    const clearSession = async () => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.evaluate(() => {
        localStorage.removeItem("shopsphere.access");
        localStorage.removeItem("shopsphere.refresh");
      });
    };

    // ------------------------------------------------------------------
    // 1. Logged-out Header Dropdown & Footer without Staff Control Center
    // ------------------------------------------------------------------
    await page.setViewportSize({ width: 1440, height: 900 });
    await clearSession();
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Sign in" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Register" })).toHaveCount(0);

    const accountBtn = page.getByRole("button", { name: "Account menu" });
    await expect(accountBtn).toBeVisible();
    await accountBtn.click();
    await page.waitForTimeout(300);
    await expect(page.getByText("New customer?")).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Register" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Login" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Become a Seller" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Privacy Policy" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "01_header_logged_out_dropdown.png") });
    await page.keyboard.press("Escape");

    // Verify public footer has NO "Staff Control Center" link
    const footer = page.locator("footer");
    await footer.scrollIntoViewIfNeeded();
    await expect(footer.getByText("Staff Control Center")).toHaveCount(0);
    await footer.screenshot({ path: path.join(SHOT_DIR, "14_footer_no_staff_control_center.png") });

    // ------------------------------------------------------------------
    // 2. Customer Registration (no role selector) + role tampering check
    // ------------------------------------------------------------------
    await page.goto("/register", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Create account/i })).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(page.getByText(/I want to/i)).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOT_DIR, "05_register_no_role_selector.png") });

    // Test password visibility toggle on /register
    await page.locator("#full_name").fill("Ananya Rao");
    await page.locator("#email").fill(custEmail);
    await page.locator("#password").fill(pass);
    await page.locator("#confirm_password").fill(pass);
    await page.getByRole("button", { name: "Show password", exact: true }).click();
    await expect(page.locator("#password")).toHaveAttribute("type", "text");
    await page.screenshot({ path: path.join(SHOT_DIR, "07_password_visibility_toggle.png") });

    await page.locator("main form button[type='submit']").click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });

    // Capture logged-in customer dropdown
    await page.getByRole("button", { name: "User account menu" }).click();
    await page.waitForTimeout(300);
    await expect(page.getByRole("menuitem", { name: "Customer Dashboard" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Become a Seller" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Seller Dashboard" })).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOT_DIR, "02_header_customer_dropdown.png") });
    await page.keyboard.press("Escape");

    // Verify customer cannot access /control-center or /admin
    await page.goto("/control-center");
    await expect(page).not.toHaveURL(/\/control-center/);
    await page.goto("/admin");
    await expect(page).not.toHaveURL(/\/admin/);

    // Verify API role tampering still produces CUSTOMER only
    const tamperRes = await request.post(`${API_BASE}/api/auth/register`, {
      data: {
        full_name: "Tamper Buyer",
        email: otherCustEmail,
        password: pass,
        role: "ADMIN",
      },
    });
    expect(tamperRes.ok()).toBeTruthy();
    const tamperData = await tamperRes.json();
    expect(tamperData.user.role).toBe("customer");
    expect(tamperData.user.status).toBe("active");
    const otherCustToken = tamperData.access_token as string;

    // Customer profile phone number management
    await page.goto("/profile", { waitUntil: "networkidle" });
    await page.locator("#profile-phone").fill("+91 98765 11111");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/Your profile details have been updated/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#profile-phone")).toHaveValue("+91 98765 11111");
    await page.screenshot({ path: path.join(SHOT_DIR, "11_customer_profile_phone.png") });

    // ------------------------------------------------------------------
    // 3. Unified Login page screenshot
    // ------------------------------------------------------------------
    await clearSession();
    await page.goto("/login", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Sign in/i })).toBeVisible();
    await expect(page.locator("#phone")).toHaveCount(0);
    await page.screenshot({ path: path.join(SHOT_DIR, "06_unified_login.png") });

    // ------------------------------------------------------------------
    // 4. Dedicated Seller Onboarding (new applicant + private KYC PNG)
    // ------------------------------------------------------------------
    await page.goto("/seller/apply", { waitUntil: "networkidle" });
    await page.locator("#apply-full-name").fill("Kabir Mehta");
    await page.locator("#apply-account-email").fill(applicantEmail);
    await page.locator("#apply-password").fill(pass);
    await page.locator("#apply-confirm-password").fill(pass);
    await page.locator("#apply-store-name").fill(`Kabir Crafts ${ts}`);
    await page.locator("#apply-business-name").fill("Kabir Crafts Private Limited");
    await page.locator("#apply-contact-email").fill(applicantEmail);
    await page.locator("#apply-contact-phone").fill("+91 98200 22222");
    await page.locator("#apply-address").fill("18 Artisan Lane, Pune, MH 411001");
    await page.locator("#apply-tax-id").fill("ABCDE1234F");
    await page.locator('input[type="file"]').setInputFiles({
      name: "kyc_id_sample.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({
      path: path.join(SHOT_DIR, "08_seller_application_form.png"),
      fullPage: true,
    });

    await page.getByRole("button", { name: /Submit Application for Review/i }).click();
    await expect(page.getByRole("heading", { name: /Application Submitted!/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText("PENDING", { exact: true })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "09_seller_application_pending.png") });

    // Log out and log back in as pending seller via unified /login -> verify status view
    await clearSession();
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.locator("#email").fill(applicantEmail);
    await page.locator("#password").fill(pass);
    await page.locator("main form button[type='submit']").click();
    await expect(page.getByText(/Your seller application is under review/i)).toBeVisible({
      timeout: 10_000,
    });

    // Verify pending seller API calls are denied
    const pendingLoginRes = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: applicantEmail, password: pass },
    });
    const pendingToken = (await pendingLoginRes.json()).access_token as string;
    const deniedSellerOrders = await request.get(`${API_BASE}/api/seller/orders`, {
      headers: { Authorization: `Bearer ${pendingToken}` },
    });
    expect(deniedSellerOrders.status()).toBe(403);

    // Seed a rejected seller application via API to verify rejected state
    const rejOnboard = await request.post(`${API_BASE}/api/seller-applications/onboard`, {
      multipart: {
        full_name: "Rejected Applicant",
        email: rejectedEmail,
        password: pass,
        confirm_password: pass,
        store_name: `Rejected Store ${ts}`,
        contact_email: rejectedEmail,
      },
    });
    expect(rejOnboard.ok()).toBeTruthy();
    const rejAppId = (await rejOnboard.json()).application.id as string;

    // ------------------------------------------------------------------
    // 5. Admin Login, Seller Application Review (KYC preview), Reject & Approve
    // ------------------------------------------------------------------
    const adminLoginRes = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    expect(adminLoginRes.ok()).toBeTruthy();
    const adminData = await adminLoginRes.json();
    const adminToken = adminData.access_token as string;

    // Reject the rejected test applicant
    const rejReview = await request.post(
      `${API_BASE}/api/admin/seller-applications/${rejAppId}/review`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { action: "reject", admin_reason: "Incomplete business proof" },
      },
    );
    expect(rejReview.ok()).toBeTruthy();

    // Verify rejected seller login sees rejection message + reason
    await clearSession();
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.locator("#email").fill(rejectedEmail);
    await page.locator("#password").fill(pass);
    await page.locator("main form button[type='submit']").click();
    await expect(page.getByText(/Seller Application Not Approved/i)).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByText(/Incomplete business proof/i)).toBeVisible();

    // Verify non-admin cannot approve seller application via API
    const appsList = await request.get(`${API_BASE}/api/admin/seller-applications?status=pending`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const pendingApp = (await appsList.json()).items.find(
      (a: { contact_email: string }) => a.contact_email === applicantEmail,
    );
    expect(pendingApp).toBeTruthy();

    const forbiddenApprove = await request.post(
      `${API_BASE}/api/admin/seller-applications/${pendingApp.id}/review`,
      {
        headers: { Authorization: `Bearer ${otherCustToken}` },
        data: { action: "approve" },
      },
    );
    expect(forbiddenApprove.status()).toBe(403);

    // Admin logs in and views dropdown + profile phone + seller applications review dialog
    await setSession(adminData.access_token, adminData.refresh_token);
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "User account menu" }).click();
    await page.waitForTimeout(300);
    await expect(page.getByRole("menuitem", { name: "Admin Control Center" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "04_header_admin_dropdown.png") });
    await page.keyboard.press("Escape");

    // Admin profile phone
    await page.goto("/control-center/settings", { waitUntil: "networkidle" });
    await page.locator("#admin-phone").fill("+91 98111 33333");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText(/Administrator profile updated/i)).toBeVisible({ timeout: 10_000 });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page.locator("#admin-phone")).toHaveValue("+91 98111 33333");
    await page.screenshot({ path: path.join(SHOT_DIR, "13_admin_profile_phone.png") });

    // Admin reviews Kabir Crafts application + previews private KYC photo
    await page.goto("/control-center/seller-applications", { waitUntil: "networkidle" });
    const row = page.getByRole("row", { name: new RegExp(`Kabir Crafts ${ts}`) });
    await expect(row).toBeVisible({ timeout: 10_000 });
    await row.getByRole("button", { name: "Review" }).click();
    await expect(page.getByText("AB******4F")).toBeVisible();
    await page.getByRole("button", { name: /View Private KYC Document/i }).click();
    await expect(page.getByAltText("Seller KYC verification document")).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({ path: path.join(SHOT_DIR, "10_admin_seller_review_dialog.png") });

    await page.getByRole("button", { name: /Approve & Activate Seller/i }).click();
    await expect(page.getByText(/approved — seller role activated/i)).toBeVisible({
      timeout: 10_000,
    });

    // ------------------------------------------------------------------
    // 6. Approved Seller Login, Dropdown, Profile Phone, Pickup Addresses, Blank Image/MRP Product
    // ------------------------------------------------------------------
    await clearSession();
    await page.goto("/login", { waitUntil: "networkidle" });
    await page.locator("#email").fill(applicantEmail);
    await page.locator("#password").fill(pass);
    await page.locator("main form button[type='submit']").click();
    await expect(page).toHaveURL(/\/seller\/dashboard/, { timeout: 15_000 });

    await page.getByRole("button", { name: "User account menu" }).click();
    await page.waitForTimeout(300);
    await expect(page.getByRole("menuitem", { name: "Seller Dashboard" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Pickup / Dispatch Addresses" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "03_header_seller_dropdown.png") });
    await page.keyboard.press("Escape");

    // Seller profile phone
    await page.goto("/profile", { waitUntil: "networkidle" });
    await page.locator("#profile-phone").fill("+91 98200 44444");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText(/Your profile details have been updated/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({ path: path.join(SHOT_DIR, "12_seller_profile_phone.png") });

    // Seller pickup addresses
    const sellerLoginRes = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: applicantEmail, password: pass },
    });
    const sellerLoginData = await sellerLoginRes.json();
    const sellerToken = sellerLoginData.access_token as string;

    const pickup1 = await request.post(`${API_BASE}/api/seller/pickup-addresses`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: {
        label: "Warehouse",
        contact_name: "Kabir Dispatch Desk",
        phone: "9820099999",
        line1: "Plot 12 Industrial Area",
        city: "Pune",
        state: "Maharashtra",
        postal_code: "411018",
        country: "India",
        is_default: true,
      },
    });
    expect(pickup1.ok()).toBeTruthy();
    const pickup2 = await request.post(`${API_BASE}/api/seller/pickup-addresses`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: {
        label: "Store",
        contact_name: "Flagship Counter",
        phone: "9820088888",
        line1: "7 MG Road",
        city: "Pune",
        state: "Maharashtra",
        postal_code: "411001",
        country: "India",
        is_default: false,
      },
    });
    expect(pickup2.ok()).toBeTruthy();

    await page.goto("/seller/addresses", { waitUntil: "networkidle" });
    await expect(page.getByText("Plot 12 Industrial Area")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "22_seller_pickup_addresses.png") });

    // Seller product creation dialog with blank Cover Image URL & blank MRP
    await page.goto("/seller/products", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /New product/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "19_seller_product_blank_image_mrp.png") });
    await page.keyboard.press("Escape");

    // Seed seller product with blank image via API (optional image + optional MRP)
    const catsRes = await request.get(`${API_BASE}/api/categories`);
    const cats = (await catsRes.json()) as Array<{ id: string; parent_id?: string | null }>;
    const catId = (cats.find((c) => c.parent_id) ?? cats[0]).id;

    const prodNoImgRes = await request.post(`${API_BASE}/api/products`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: {
        name: `Handcrafted Brass Lamp ${ts}`,
        description: "Authentic handcrafted brass lamp with optional cover image omitted.",
        price: "1499.00",
        mrp: null,
        stock: 15,
        image_url: "",
        category_id: catId,
        specifications: JSON.stringify({ Material: "Solid Brass", Weight: "1.2 kg" }),
      },
    });
    expect(prodNoImgRes.ok()).toBeTruthy();
    const sellerProd = await prodNoImgRes.json();
    expect(sellerProd.image_url).toBeNull();

    // ------------------------------------------------------------------
    // 7. Customer Address Book, Checkout, Order Confirmation (Desktop + Mobile), Fulfilment, Receipt PDF
    // ------------------------------------------------------------------
    const custLoginRes = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: custEmail, password: pass },
    });
    const custData = await custLoginRes.json();
    const custToken = custData.access_token as string;
    await setSession(custData.access_token, custData.refresh_token);

    const addrRes = await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${custToken}` },
      data: {
        label: "Home",
        recipient_name: "Ananya Rao",
        phone: "9876511111",
        line1: "24 Residency Road",
        city: "Bengaluru",
        state: "Karnataka",
        postal_code: "560025",
        country: "India",
        is_default: true,
      },
    });
    expect(addrRes.ok()).toBeTruthy();
    const addrId = (await addrRes.json()).id as string;

    await page.goto("/account/addresses", { waitUntil: "networkidle" });
    await expect(page.getByText("24 Residency Road")).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "21_customer_address_book.png") });

    // Create order through real cart + quote + order create APIs
    const cartRes = await request.post(`${API_BASE}/api/cart/add`, {
      headers: { Authorization: `Bearer ${custToken}` },
      data: { product_id: sellerProd.id, quantity: 2 },
    });
    expect(cartRes.ok()).toBeTruthy();
    const quoteRes = await request.post(`${API_BASE}/api/orders/quote`, {
      headers: { Authorization: `Bearer ${custToken}` },
      data: { shipping_address_id: addrId, shipping_method: "standard" },
    });
    expect(quoteRes.ok()).toBeTruthy();
    const quote = await quoteRes.json();
    const orderRes = await request.post(`${API_BASE}/api/orders/create`, {
      headers: { Authorization: `Bearer ${custToken}` },
      data: {
        shipping_address_id: addrId,
        shipping_method: "standard",
        payment_method: "card",
        expected_total: Number(quote.total_amount),
        quote_id: quote.quote_id,
      },
    });
    expect(orderRes.ok()).toBeTruthy();
    const order = await orderRes.json();

    // Complete simulated demo payment so order moves to confirmed and appears under seller "Needs action"
    const payCreate = await request.post(`${API_BASE}/api/payment/create`, {
      headers: { Authorization: `Bearer ${custToken}` },
      data: { order_id: order.id, payment_method: "card" },
    });
    expect(payCreate.ok()).toBeTruthy();
    const payTx = await payCreate.json();
    const payComplete = await request.post(
      `${API_BASE}/api/payment/${payTx.transaction_id}/complete`,
      {
        headers: { Authorization: `Bearer ${custToken}` },
        data: { result: "success" },
      },
    );
    expect(payComplete.ok()).toBeTruthy();

    // Order Confirmation Desktop + Mobile overflow check
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/orders/${order.id}`, { waitUntil: "networkidle" });
    await expect(page.getByText(/Simulated Payment/i)).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "24_order_confirmation_desktop.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(mobileOverflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: path.join(SHOT_DIR, "25_order_confirmation_mobile.png") });

    // Receipt Preview & REAL PDF Download
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/orders/${order.id}/receipt`, { waitUntil: "networkidle" });
    await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Download PDF" })).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "15_receipt_preview_actions.png") });

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download PDF" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.pdf$/i);
    const pdfPath = path.join(SHOT_DIR, "shopsphere_receipt_sample.pdf");
    await download.saveAs(pdfPath);
    const pdfBytes = fs.readFileSync(pdfPath);
    expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(pdfBytes.length).toBeGreaterThan(1000);

    // Unauthorized customer receipt PDF access is denied (404)
    const unauthPdf = await request.get(`${API_BASE}/api/orders/${order.id}/invoice.pdf`, {
      headers: { Authorization: `Bearer ${otherCustToken}` },
    });
    expect(unauthPdf.status()).toBe(404);

    // ------------------------------------------------------------------
    // 8. Seller Fulfilment Pickup Selection screenshot
    // ------------------------------------------------------------------
    await setSession(sellerToken, sellerLoginData.refresh_token);
    await page.goto("/seller/orders", { waitUntil: "networkidle" });
    await expect(page.getByText(/Handcrafted Brass Lamp/i)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: path.join(SHOT_DIR, "23_seller_fulfilment_pickup_select.png") });

    // ------------------------------------------------------------------
    // 9. Product Details & Specs + 2-product & 4-product Compare screenshots
    // ------------------------------------------------------------------
    await page.setViewportSize({ width: 1440, height: 900 });
    const listRes = await request.get(`${API_BASE}/api/products?has_image=true&limit=6`);
    const catalogItems = ((await listRes.json()).items ?? []) as Array<{
      id: string;
      name: string;
    }>;
    expect(catalogItems.length).toBeGreaterThanOrEqual(4);

    await page.goto(`/products/${catalogItems[0].id}`, { waitUntil: "networkidle" });
    await expect(page.getByRole("tab", { name: "Specifications" })).toBeVisible();
    await page.getByRole("tab", { name: "Specifications" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(SHOT_DIR, "20_pdp_specifications.png") });

    // 2-product comparison (seed canonical compare localStorage key)
    const twoIds = catalogItems.slice(0, 2).map((p) => p.id);
    await page.evaluate((ids) => {
      localStorage.setItem("shopsphere.compare_ids", JSON.stringify(ids));
    }, twoIds);
    await page.goto("/compare", { waitUntil: "networkidle" });
    await expect(page.getByText(/Comparing 2 of 4/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Side-by-Side Comparison Matrix/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({
      path: path.join(SHOT_DIR, "17_compare_two_products.png"),
      fullPage: true,
    });

    // 4-product comparison
    const fourIds = catalogItems.slice(0, 4).map((p) => p.id);
    await page.evaluate((ids) => {
      localStorage.setItem("shopsphere.compare_ids", JSON.stringify(ids));
    }, fourIds);
    await page.goto("/compare", { waitUntil: "networkidle" });
    await expect(page.getByText(/Comparing 4 of 4/i)).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/Side-by-Side Comparison Matrix/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({
      path: path.join(SHOT_DIR, "18_compare_four_products.png"),
      fullPage: true,
    });
  });
});
