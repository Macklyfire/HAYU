import { test, expect } from "@playwright/test";

test("diagnostic: check URL and route at /pms", async ({ page }) => {
  await page.goto("/pms");
  await page.waitForTimeout(3000);
  
  // Check the URL - this will fail and show the actual URL
  await expect(page).toHaveURL(/\/pms/);
  
  // Check if PMS app is rendered
  await expect(page.locator(".ec-login-page, .gov-portal, .gov-workspace").first()).toBeVisible();
});
