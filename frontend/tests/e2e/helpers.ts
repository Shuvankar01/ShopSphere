/**
 * E2E test helpers for authentication and test data management.
 *
 * Uses the backend API directly for setup/cleanup, while UI interactions
 * test the actual frontend behavior.
 */
import { Page, expect } from "@playwright/test";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

/** Log in via the backend API and store tokens in localStorage. Returns the access token. */
export async function loginViaAPI(page: Page, email: string, password: string): Promise<string> {
  await page.goto("/");
  const response = await page.request.post(`${API_BASE}/api/auth/login`, {
    data: { email, password },
  });
  if (!response.ok()) {
    throw new Error(`Login failed: ${response.status()}`);
  }
  const data = await response.json();
  await page.evaluate((tokens) => {
    localStorage.setItem("shopsphere.access", tokens.access_token);
    localStorage.setItem("shopsphere.refresh", tokens.refresh_token);
  }, data);
  return data.access_token;
}

/**
 * Register a user via the backend API and store tokens in localStorage.
 * Public `/api/auth/register` always creates active customer accounts.
 * When `role === "seller"` is requested for test setup, the user submits a
 * seller application and the seeded admin approves it through the real API.
 */
export async function registerViaAPI(
  page: Page,
  email: string,
  password: string,
  full_name: string,
  role: string = "customer",
): Promise<string> {
  await page.goto("/");
  const response = await page.request.post(`${API_BASE}/api/auth/register`, {
    data: { full_name, email, password },
  });
  if (!response.ok()) {
    throw new Error(`Registration failed: ${response.status()}`);
  }
  let data = await response.json();

  if (role === "seller") {
    const appResp = await page.request.post(`${API_BASE}/api/seller-applications`, {
      headers: { Authorization: `Bearer ${data.access_token}` },
      data: {
        store_name: `${full_name} Store`,
        contact_email: email,
      },
    });
    if (!appResp.ok()) {
      throw new Error(
        `Seller application setup failed: ${appResp.status()} ${await appResp.text()}`,
      );
    }
    const appData = await appResp.json();

    const adminLogin = await page.request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    if (!adminLogin.ok()) {
      throw new Error(`Admin login for seller setup failed: ${adminLogin.status()}`);
    }
    const adminToken = (await adminLogin.json()).access_token;

    const reviewResp = await page.request.post(
      `${API_BASE}/api/admin/seller-applications/${appData.id}/review`,
      {
        headers: { Authorization: `Bearer ${adminToken}` },
        data: { action: "approve", admin_reason: "E2E test setup approval" },
      },
    );
    if (!reviewResp.ok()) {
      throw new Error(`Admin approval failed: ${reviewResp.status()} ${await reviewResp.text()}`);
    }

    const reLogin = await page.request.post(`${API_BASE}/api/auth/login`, {
      data: { email, password },
    });
    if (!reLogin.ok()) {
      throw new Error(`Seller re-login failed: ${reLogin.status()}`);
    }
    data = await reLogin.json();
  }

  await page.evaluate((tokens) => {
    localStorage.setItem("shopsphere.access", tokens.access_token);
    localStorage.setItem("shopsphere.refresh", tokens.refresh_token);
  }, data);
  return data.access_token;
}

/**
 * Log in via the actual frontend login form using real browser interaction.
 *
 * The login form uses react-hook-form's handleSubmit on the form's onSubmit
 * prop. We fill the fields via UI, then click the submit button. The click
 * fires the native submit event which react-hook-form catches. We wait for
 * the page to reach network idle and the button to be enabled before
 * clicking, ensuring React has fully hydrated the form handlers.
 */
export async function loginViaUI(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel(/Email/).fill(email);
  await page.getByLabel(/Password/).fill(password);
  const submitButton = page.locator("main form button[type='submit']");
  await expect(submitButton).toBeVisible();
  await expect(submitButton).toBeEnabled();
  await submitButton.click();
  // Assert we navigated away from /login (successful login redirects)
  await expect(page).not.toHaveURL("/login", { timeout: 10000 });
}

/**
 * Attempt login via the actual frontend login form with invalid credentials.
 * Asserts the visible error toast is shown and the page stays on /login.
 */
export async function attemptInvalidLoginViaUI(page: Page, email: string, password: string) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel(/Email/).fill(email);
  await page.getByLabel(/Password/).fill(password);
  const submitButton = page.locator("main form button[type='submit']");
  await expect(submitButton).toBeVisible();
  await expect(submitButton).toBeEnabled();
  await submitButton.click();
  // Should stay on login page (invalid credentials -> no redirect)
  await expect(page).toHaveURL(/login/, { timeout: 10000 });
  // Error appears as sonner toast; verify the error toast is visible.
  await expect(page.locator(".toast")).toBeVisible({ timeout: 10000 });
}

/** Create a test product via the API as an authenticated seller. Returns the product ID. */
export async function createTestProduct(page: Page, accessToken: string): Promise<string> {
  const catsResp = await page.request.get(`${API_BASE}/api/categories`);
  const cats: Array<{ id: string; name: string }> = await catsResp.json();
  const category = cats.find((c) => c.name === "Electronics");
  if (!category) {
    throw new Error("Required 'Electronics' category not found for E2E test product creation.");
  }

  const resp = await page.request.post(`${API_BASE}/api/products`, {
    data: {
      name: `E2E Test Product ${Date.now()}`,
      description: "Test product for E2E cart/checkout tests",
      price: "999.00",
      stock: 10,
      category_id: category.id,
    },
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok()) {
    throw new Error(`Product creation failed: ${resp.status()}`);
  }
  const data = await resp.json();
  return data.id;
}

/** Delete a test product via the API as its owner. Non-fatal on failure. */
export async function deleteTestProduct(page: Page, accessToken: string, productId: string) {
  try {
    await page.request.delete(`${API_BASE}/api/products/${productId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch {
    // Cleanup failure must not fail the test; product will be cleaned by backend teardown.
  }
}

/** Register a seller via API, then log them in via UI. Returns { email, token, productId }. */
export async function setupSellerWithProduct(page: Page): Promise<{
  email: string;
  token: string;
  productId: string;
}> {
  const email = `e2e_seller_${Date.now()}@example.com`;
  const token = await registerViaAPI(page, email, "E2eTest123!", "E2E Test Seller", "seller");
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await loginViaUI(page, email, "E2eTest123!");
  const productId = await createTestProduct(page, token);
  return { email, token, productId };
}
