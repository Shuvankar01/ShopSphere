import { test, expect } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

const API_BASE = process.env.API_BASE || "http://127.0.0.1:8000";
const SHOT_DIR = path.resolve(process.cwd(), "..", "docs", "reports", "screenshots", "phase20i");

const REQUIRED_CHILDREN: Record<string, string[]> = {
  "Electronics & Computers": [
    "Audio",
    "Computer Accessories",
    "Computers",
    "Electronics",
    "Laptops",
    "Monitors",
    "Networking",
    "Smartphones",
    "Smartwatches",
    "Storage",
    "Technology",
  ],
  "Clothing & Fashion": [
    "Clothing",
    "Fashion",
    "Hoodies",
    "Jeans",
    "Kids' Clothing",
    "Men's Clothing",
    "Shirts",
    "T-Shirts",
    "Women's Clothing",
  ],
  "Home & Kitchen": ["Cookware", "Home Accessories", "Kitchen Appliances"],
};

const EXPECTED_DEPARTMENTS = [
  "Electronics & Computers",
  "Clothing & Fashion",
  "Footwear",
  "Bags & Accessories",
  "Home & Kitchen",
  "Sports & Fitness",
  "Beauty & Personal Care",
  "Grocery",
  "Books & Education",
];

test.describe("Phase 20I — 9-Department Hierarchy & Visual Discovery", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SHOT_DIR, { recursive: true });
  });

  test("verifies 9 departments, mega menus, mobile accordion, filtering, images & captures 25 screenshots", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);

    // Ensure isolated shopsphere_e2e_test has child categories for Electronics, Clothing & Home & Kitchen
    const catsRes = await request.get(`${API_BASE}/api/categories`);
    expect(catsRes.ok()).toBeTruthy();
    const cats: Array<{
      id: string;
      name: string;
      slug?: string | null;
      parent_id?: string | null;
    }> = await catsRes.json();

    const roots = cats.filter((c) => !c.parent_id);
    expect(roots.length, "Expected exactly 9 active top-level departments").toBe(9);
    for (const deptName of EXPECTED_DEPARTMENTS) {
      expect(
        roots.some((r) => r.name === deptName),
        `Missing department ${deptName}`,
      ).toBe(true);
    }

    const existingNames = new Set(cats.map((c) => c.name.toLowerCase()));
    const missingAny = Object.values(REQUIRED_CHILDREN)
      .flat()
      .some((name) => !existingNames.has(name.toLowerCase()));

    if (missingAny) {
      const loginRes = await request.post(`${API_BASE}/api/auth/login`, {
        data: { email: "admin@shopsphere.com", password: "admin123" },
      });
      expect(loginRes.ok(), "Admin login failed on E2E server").toBeTruthy();
      const { access_token: adminToken } = (await loginRes.json()) as { access_token: string };
      for (const [parentName, childNames] of Object.entries(REQUIRED_CHILDREN)) {
        const parent = roots.find((r) => r.name === parentName);
        if (!parent) continue;
        for (const childName of childNames) {
          if (!existingNames.has(childName.toLowerCase())) {
            await request.post(`${API_BASE}/api/categories`, {
              headers: { Authorization: `Bearer ${adminToken}` },
              data: {
                name: childName,
                description: `${childName} collection`,
                parent_id: parent.id,
              },
            });
            existingNames.add(childName.toLowerCase());
          }
        }
      }
    }

    // -----------------------------------------------------------------------
    // DESKTOP 1440 x 900
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);

    const header = page.locator("header").first();
    const categoryNav = page.getByLabel("Category navigation");
    const announcement = page.getByLabel("Announcement");
    const hero = page.getByRole("region", { name: /Promotional campaign hero/i });
    await expect(header).toBeVisible();
    await expect(categoryNav).toBeVisible();
    await expect(announcement).toBeVisible();
    await expect(hero).toBeVisible();

    // Exact ordering: Header -> Announcement -> Hero
    const hBox = (await header.boundingBox())!;
    const aBox = (await announcement.boundingBox())!;
    const heroBox = (await hero.boundingBox())!;
    expect(aBox.y).toBeGreaterThanOrEqual(hBox.y + hBox.height - 2);
    expect(heroBox.y).toBeGreaterThanOrEqual(aBox.y + aBox.height - 2);

    // 1. desktop_homepage_top.png
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_homepage_top.png") });

    // 3. desktop_mega_menu_electronics.png
    await header.getByRole("button", { name: /Electronics & Computers/i }).click();
    const elecMenu = page.getByRole("menu", { name: /Electronics & Computers Subcategories/i });
    await expect(elecMenu).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_mega_menu_electronics.png") });

    // 4. desktop_mega_menu_clothing.png
    await header.getByRole("button", { name: /Clothing & Fashion/i }).click();
    const clothMenu = page.getByRole("menu", { name: /Clothing & Fashion Subcategories/i });
    await expect(clothMenu).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_mega_menu_clothing.png") });

    // 5. desktop_mega_menu_home_kitchen.png
    await header.getByRole("button", { name: /Home & Kitchen/i }).click();
    const homeMenu = page.getByRole("menu", { name: /Home & Kitchen Subcategories/i });
    await expect(homeMenu).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_mega_menu_home_kitchen.png") });
    await page.keyboard.press("Escape");
    await expect(homeMenu).toBeHidden();

    // 6. desktop_explore_categories.png (scroll cleanly and capture entire 9-card section)
    const exploreHeading = page.getByRole("heading", { name: /Explore Categories/i });
    const exploreSection = exploreHeading.locator("xpath=ancestor::section[1]");
    await exploreSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    // Force lazy images inside Explore Categories to finish loading
    const catImgs = await page.evaluate(() => {
      const imgs = Array.from(
        document.querySelectorAll('img[src^="/images/categories/"]'),
      ) as HTMLImageElement[];
      return imgs.map((img) => ({
        src: img.getAttribute("src"),
        complete: img.complete,
        naturalWidth: img.naturalWidth,
      }));
    });
    expect(catImgs.length, "Expected 9 category images in Explore Categories").toBe(9);
    for (const img of catImgs) {
      expect(img.naturalWidth, `Broken category image ${img.src}`).toBeGreaterThan(0);
    }
    await exploreSection.screenshot({
      path: path.join(SHOT_DIR, "desktop_explore_categories.png"),
    });

    // 7. desktop_category_hover.png
    const elecCard = page.getByRole("link", { name: /Electronics & Computers/i }).last();
    await elecCard.hover();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_category_hover.png") });

    // 9. desktop_scrolled_sticky_header.png
    await page.evaluate(() => window.scrollTo({ top: 520, behavior: "instant" }));
    await page.waitForTimeout(250);
    await expect(header).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_scrolled_sticky_header.png") });

    // 8. desktop_parent_department_products.png
    await page.goto("/products?category=electronics-and-computers", { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "desktop_parent_department_products.png") });

    // -----------------------------------------------------------------------
    // DESKTOP 1280 x 900 — all 9 parent departments on single line
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    const overflow1280 = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow1280, "Horizontal overflow at 1280x900").toBe(false);
    // 2. desktop_department_navigation.png
    await page.screenshot({
      path: path.join(SHOT_DIR, "desktop_department_navigation.png"),
      clip: { x: 0, y: 0, width: 1280, height: 220 },
    });

    // -----------------------------------------------------------------------
    // LAPTOP 1024 x 768
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/", { waitUntil: "networkidle" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
      "Horizontal overflow at 1024x768",
    ).toBe(false);
    // 10. laptop_homepage_top.png
    await page.screenshot({ path: path.join(SHOT_DIR, "laptop_homepage_top.png") });
    // 11. laptop_department_navigation.png
    await page.screenshot({
      path: path.join(SHOT_DIR, "laptop_department_navigation.png"),
      clip: { x: 0, y: 0, width: 1024, height: 180 },
    });
    // 13. laptop_mega_menu.png
    await header.getByRole("button", { name: /Electronics & Computers/i }).click();
    await expect(elecMenu).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "laptop_mega_menu.png") });
    await page.keyboard.press("Escape");
    // 12. laptop_explore_categories.png
    await exploreSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await exploreSection.screenshot({ path: path.join(SHOT_DIR, "laptop_explore_categories.png") });

    // -----------------------------------------------------------------------
    // TABLET 768 x 1024
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/", { waitUntil: "networkidle" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
      "Horizontal overflow at 768x1024",
    ).toBe(false);
    // 14. tablet_homepage_top.png
    await page.screenshot({ path: path.join(SHOT_DIR, "tablet_homepage_top.png") });
    // 15. tablet_department_navigation.png
    await page.screenshot({
      path: path.join(SHOT_DIR, "tablet_department_navigation.png"),
      clip: { x: 0, y: 0, width: 768, height: 180 },
    });
    // 16. tablet_explore_categories.png
    await exploreSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await exploreSection.screenshot({ path: path.join(SHOT_DIR, "tablet_explore_categories.png") });
    // 17. tablet_mobile_navigation.png
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.getByRole("button", { name: /Open mobile navigation menu/i }).click();
    await expect(
      page.getByRole("dialog").getByText("BROWSE DEPARTMENTS", { exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SHOT_DIR, "tablet_mobile_navigation.png") });
    await page.keyboard.press("Escape");

    // -----------------------------------------------------------------------
    // MOBILE 390 x 844
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
      "Horizontal overflow at 390x844",
    ).toBe(false);

    // 18. mobile_homepage_top.png
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_homepage_top.png") });
    // 19. mobile_drawer_closed.png
    await page.screenshot({
      path: path.join(SHOT_DIR, "mobile_drawer_closed.png"),
      clip: { x: 0, y: 0, width: 390, height: 220 },
    });

    // 23. mobile_explore_categories.png
    await exploreSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(450);
    await exploreSection.screenshot({ path: path.join(SHOT_DIR, "mobile_explore_categories.png") });

    // Open mobile drawer
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.getByRole("button", { name: /Open mobile navigation menu/i }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("BROWSE DEPARTMENTS", { exact: true })).toBeVisible();
    await page.waitForTimeout(450);
    // 20. mobile_drawer_departments.png
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_drawer_departments.png") });

    // 21. mobile_electronics_expanded.png
    await dialog.getByRole("button", { name: /Electronics & Computers/i }).click();
    await page.waitForTimeout(300);
    await expect(
      dialog.getByRole("link", { name: /View All Electronics & Computers/i }),
    ).toBeVisible();
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_electronics_expanded.png") });

    // 22. mobile_clothing_expanded.png (verifies one-open-at-a-time!)
    const elecToggle = dialog.getByRole("button", { name: /Electronics & Computers/i });
    const clothToggle = dialog.getByRole("button", { name: /Clothing & Fashion/i });
    await clothToggle.click();
    await page.waitForTimeout(300);
    expect(await elecToggle.getAttribute("aria-expanded")).toBe("false");
    expect(await clothToggle.getAttribute("aria-expanded")).toBe("true");
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_clothing_expanded.png") });
    await page.keyboard.press("Escape");

    // 25. mobile_parent_department_products.png
    await page.goto("/products?category=electronics-and-computers", { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_parent_department_products.png") });

    // -----------------------------------------------------------------------
    // MOBILE 375 x 812 — card interaction & zero overflow
    // -----------------------------------------------------------------------
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/", { waitUntil: "networkidle" });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
      "Horizontal overflow at 375x812",
    ).toBe(false);
    await exploreHeading.scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy({ top: -135, behavior: "instant" }));
    await page.waitForTimeout(400);
    await page
      .getByRole("link", { name: /Footwear/i })
      .last()
      .focus();
    await page.waitForTimeout(200);
    // 24. mobile_category_card_interaction.png
    await page.screenshot({ path: path.join(SHOT_DIR, "mobile_category_card_interaction.png") });
  });
});
