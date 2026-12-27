import { test, expect } from "@playwright/test";

const viewports = [
  { name: "mobile-360x800", width: 360, height: 800 },
  { name: "mobile-375x812", width: 375, height: 812 },
  { name: "mobile-390x844", width: 390, height: 844 },
  { name: "tablet-768x1024", width: 768, height: 1024 },
  { name: "desktop-1024x768", width: 1024, height: 768 },
  { name: "desktop-1280x900", width: 1280, height: 900 },
  { name: "desktop-1440x900", width: 1440, height: 900 },
];

test.describe("PDP Responsive Visual Captures", () => {
  for (const vp of viewports) {
    test(`PDP responsive view ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("http://localhost:5173/products/prod-1");
      // Wait for network or empty/detail container to render
      await page.waitForLoadState("domcontentloaded");
      await page.screenshot({
        path: `test-results/pdp-${vp.name}.png`,
        fullPage: true,
      });
    });
  }
});
