import { test, expect } from "@playwright/test";

/**
 * Thekka Sathi Pro PWA — standalone install scoped to /thekka-sathi only.
 *  - The dedicated manifest (/thekka-manifest.json) is linked ONLY on
 *    /thekka-sathi, with start_url/scope pinned to /thekka-sathi.
 *  - `/` and `/pms` must never carry the manifest link.
 *  - The "Install Mobile App" button (beforeinstallprompt) is present on
 *    the auth gate and in the workspace header.
 */
test("Thekka Sathi PWA manifest is active and scoped on /thekka-sathi", async ({ page }) => {
  await page.goto("/thekka-sathi");
  await expect(
    page.getByText(/ठेक्का साथी|Thekka Sathi|Demo Sandbox|डेमो अभ्यास/i).first(),
  ).toBeVisible({ timeout: 20000 });

  // Manifest link injected for this route only.
  const manifestLink = page.locator('link[rel="manifest"]');
  await expect(manifestLink).toBeAttached();
  await expect(manifestLink).toHaveAttribute("href", "/thekka-manifest.json");

  const manifest = await page.evaluate(async () => {
    const res = await fetch("/thekka-manifest.json");
    return res.json();
  });
  expect(manifest.name).toBe("Thekka Sathi Pro");
  expect(manifest.short_name).toBe("Thekka Sathi");
  expect(manifest.start_url).toBe("/thekka-sathi");
  expect(manifest.scope).toBe("/thekka-sathi");
  expect(manifest.display).toBe("standalone");
  expect(manifest.theme_color).toBe("#0f172a");
  expect(manifest.background_color).toBe("#ffffff");
  expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

  // Icons resolve (generated PNGs).
  const icon = await page.evaluate(async () => {
    const res = await fetch("/thekka-icon-192.png");
    return { status: res.status, type: res.headers.get("content-type") };
  });
  expect(icon.status).toBe(200);
  expect(icon.type).toContain("image/png");

  // Install button on the auth gate (beforeinstallprompt may not fire in
  // the test browser — the button still explains how to install).
  await expect(page.getByTestId("thekka-install-app-auth")).toBeVisible();
});

test("PWA manifest is NOT active on / or /pms", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /Thekka Sathi/i }).first(),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);

  await page.goto("/pms");
  await expect(
    page.locator(".ec-login-page, .gov-portal, .gov-workspace, .app-shell").first(),
  ).toBeVisible({ timeout: 20000 });
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0);
});

test("Install Mobile App button appears in the Thekka Sathi header", async ({ page }) => {
  await page.goto("/thekka-sathi");
  await page
    .getByRole("button", { name: /डेमो अभ्यास|Demo Sandbox/i })
    .first()
    .click();
  await expect(page.getByTestId("thekka-install-app")).toBeVisible({ timeout: 20000 });
});
