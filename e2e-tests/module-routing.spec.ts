import { test, expect } from "@playwright/test";

/**
 * Module routing smoke test — the three cleanly separated modules under
 * `src/` must each render at their route after the reorganization:
 *  - `/`            → portfolio (`src/portfolio/PersonalWebsite`)
 *  - `/pms`         → PMS (`src/pms/PmsApp` → `src/pms/pages/Index`)
 *  - `/thekka-sathi` → Thekka Sathi Pro (`src/thekka-sathi/ThekkaSathi`)
 */
test("portfolio renders at /", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /PMS/i }).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /Thekka Sathi/i }).first()).toBeVisible();
});

test("PMS renders at /pms", async ({ page }) => {
  await page.goto("/pms");
  // The PMS login portal (or its loading screen / dashboard) must appear —
  // never the portfolio or a 404. The portal defaults to Nepali and shows
  // the demo municipality identity, so match the bilingual branding text.
  await expect(
    page.getByText(/Loading Portal|नमूना गाउँपालिका|Demo Rural Municipality|योजना व्यवस्थापन प्रणाली|आयोजना व्यवस्थापन प्रणाली|Project Management System/i).first(),
  ).toBeVisible({ timeout: 20000 });
});

test("Thekka Sathi renders at /thekka-sathi", async ({ page }) => {
  await page.goto("/thekka-sathi");
  // Auth gate defaults to नेपाली सहज मोड — match the Nepali brand text too.
  await expect(page.getByText(/ठेक्का साथी|Thekka Sathi|Demo Sandbox|डेमो अभ्यास/i).first()).toBeVisible({ timeout: 20000 });
});
