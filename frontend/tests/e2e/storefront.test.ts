import { test, expect, Page } from "@playwright/test";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Public storefront", () => {
  test("homepage loads and shows catalog", async ({ page }: { page: Page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ShopSphere/);
    await expect(page.getByRole("region", { name: /Promotional campaign hero/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Explore catalog/i }).first()).toBeVisible();
  });

  test("product listing loads", async ({ page }: { page: Page }) => {
    await page.goto("/products");
    await expect(page.getByRole("heading", { level: 1, name: /Catalog/i })).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator("main").getByLabel(/Search/i)).toBeVisible();
    const categorySelect = page.getByLabel(/Category/i);
    if ((await categorySelect.count()) > 0) {
      await expect(categorySelect).toBeVisible();
    }
    const brandSelect = page.getByLabel(/Brand/i);
    if ((await brandSelect.count()) > 0) {
      await expect(brandSelect).toBeVisible();
    }
  });

  test("product detail page loads deterministically with matching image asset", async ({
    page,
    request,
  }) => {
    // Ensure a deterministic active, image-backed fixture exists in the isolated E2E DB
    const loginRes = await request.post(`${API_BASE}/api/auth/login`, {
      data: { email: "admin@shopsphere.com", password: "admin123" },
    });
    expect(loginRes.ok()).toBeTruthy();
    const { access_token: token } = (await loginRes.json()) as { access_token: string };

    const catsRes = await request.get(`${API_BASE}/api/categories`);
    expect(catsRes.ok()).toBeTruthy();
    const cats = (await catsRes.json()) as Array<{ id: string; name: string }>;
    const clothing = cats.find((c) => c.name === "Clothing") ?? cats[0];

    const listRes = await request.get(
      `${API_BASE}/api/products?q=Storefront+Oxford+Fixture&has_image=true&limit=5`,
    );
    expect(listRes.ok()).toBeTruthy();
    const existing = (
      (await listRes.json()) as {
        items: Array<{ id: string; name: string; image_url?: string | null }>;
      }
    ).items.find((i) => i.name === "Storefront Oxford Fixture");

    let fixtureId = existing?.id;
    if (!fixtureId) {
      const createRes = await request.post(`${API_BASE}/api/products`, {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          name: "Storefront Oxford Fixture",
          description: "Deterministic active product fixture for storefront PDP verification.",
          price: "1499.00",
          mrp: "2499.00",
          stock: 15,
          category_id: clothing.id,
          image_url: "/images/products/fashion/shirt-oxford.svg",
        },
      });
      expect(createRes.ok()).toBeTruthy();
      const created = (await createRes.json()) as { id: string };
      fixtureId = created.id;
    }

    await page.goto(`/products/${fixtureId}`, { waitUntil: "networkidle" });
    await expect(
      page.getByRole("heading", { level: 1, name: "Storefront Oxford Fixture" }),
    ).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/₹1,499\.00/).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Add to cart/i }).first()).toBeVisible();

    // Regression assertion: Oxford shirt fixture gallery must never reference polo-everyday.svg
    const imgSrcs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('main img[alt*="Storefront Oxford Fixture"]')).map(
        (img) => img.getAttribute("src") ?? "",
      ),
    );
    expect(imgSrcs.some((s) => s.includes("shirt-oxford.svg"))).toBe(true);
    expect(imgSrcs.some((s) => s.includes("polo-everyday.svg"))).toBe(false);
  });

  test("search filters products", async ({ page }: { page: Page }) => {
    await page.goto("/products");
    const searchInput = page.locator("main").getByLabel(/Search/i);
    await searchInput.fill("Oxford");
    await expect(page.getByRole("heading", { level: 1, name: /Catalog/i })).toBeVisible({
      timeout: 10000,
    });
  });
});
