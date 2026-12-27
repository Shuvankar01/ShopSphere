import { test, expect } from "@playwright/test";
import { registerViaAPI } from "./helpers";
import * as fs from "fs";
import * as path from "path";

const API_BASE = process.env.API_BASE || "http://localhost:8000";

test.describe("Phase 20G.1 — Customer Account, Profile & Dashboard Experience", () => {
  const resultsDir = path.resolve(process.cwd(), "test-results");
  const reportsDir = path.resolve(process.cwd(), "../docs/reports/screenshots");

  const saveDualScreenshot = async (page: import("@playwright/test").Page, filename: string) => {
    if (!fs.existsSync(resultsDir)) fs.mkdirSync(resultsDir, { recursive: true });
    if (!fs.existsSync(reportsDir)) fs.mkdirSync(reportsDir, { recursive: true });
    await page.screenshot({ path: path.join(resultsDir, filename), fullPage: false });
    await page.screenshot({ path: path.join(reportsDir, filename), fullPage: false });
  };

  test("customer account hub, profile editing, password change, saved addresses, and responsive viewports", async ({
    page,
    request,
  }) => {
    test.setTimeout(120000);

    const ts = Date.now();
    const email = `account.e2e.${ts}@example.com`;
    const token = await registerViaAPI(page, email, "Password123!", "Meera Krishnan");

    // Seed a default saved address via API so overview & profile show real data
    const addrRes = await request.post(`${API_BASE}/api/addresses`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        label: "Home",
        recipient_name: "Meera Krishnan",
        phone: "9876543210",
        line1: "18 Park Street",
        line2: "Apt 5A",
        city: "Kolkata",
        state: "West Bengal",
        postal_code: "700016",
        country: "India",
        is_default: true,
      },
    });
    expect(addrRes.ok()).toBeTruthy();

    // 1. Desktop Account Overview (1440x900)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/dashboard");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Welcome back, Meera/i })).toBeVisible();
    await expect(page.getByText("18 Park Street")).toBeVisible();

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(desktopOverflow).toBe(false);
    await saveDualScreenshot(page, "20g1_desktop_account_overview.png");

    // 2. Responsive viewports check (no horizontal overflow)
    for (const vp of [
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
      expect(overflow, `Horizontal overflow detected at ${vp.width}x${vp.height}`).toBe(false);
    }

    // Mobile Account Overview screenshot (390x844)
    await page.setViewportSize({ width: 390, height: 844 });
    await saveDualScreenshot(page, "20g1_mobile_account_overview.png");

    // 3. Navigate to Profile & Security (Desktop 1280x900)
    await page.setViewportSize({ width: 1280, height: 900 });
    await page
      .getByRole("link", { name: /Profile & security/i })
      .first()
      .click();
    await page.waitForURL(/\/profile/);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { name: /Profile information/i })).toBeVisible();

    // Edit profile full name
    const nameInput = page.getByLabel("Full name");
    await nameInput.fill("Meera Krishnan Nair");
    await saveDualScreenshot(page, "20g1_profile_editing.png");

    await page.getByRole("button", { name: /Save changes/i }).click();
    await expect(page.getByText(/Your profile details have been updated/i)).toBeVisible();
    await saveDualScreenshot(page, "20g1_profile_save_confirmation.png");

    // 4. Saved Addresses Overview screenshot
    const addressesHeading = page.getByRole("heading", { name: /Saved addresses/i });
    await addressesHeading.scrollIntoViewIfNeeded();
    await expect(page.getByText("18 Park Street")).toBeVisible();
    await saveDualScreenshot(page, "20g1_saved_addresses_overview.png");

    // 5. Account Security / Password Change
    const securityHeading = page.getByRole("heading", { name: /Account security/i });
    await securityHeading.scrollIntoViewIfNeeded();
    await page.getByLabel("Current password").fill("Password123!");
    await page.getByLabel("New password", { exact: true }).fill("NewSecurePass456!");
    await page.getByLabel("Confirm new password").fill("NewSecurePass456!");
    await page.getByRole("button", { name: /Update password/i }).click();
    await expect(page.getByText(/Your current session remains active/i)).toBeVisible();
    await saveDualScreenshot(page, "20g1_password_change.png");
  });
});
