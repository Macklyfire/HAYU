import { test, expect } from "@playwright/test";
import { openEvaluation } from "./fixtures/security-auth";

/**
 * Module routing smoke test — the four cleanly separated modules under
 * `src/` must each render at their route after the reorganization:
 *  - `/`            → portfolio (`src/portfolio/PersonalWebsite`)
 *  - `/pms`         → PMS (`src/pms/PmsApp` → `src/pms/pages/Index`)
 *  - `/thekka-sathi` → Thekka Sathi Pro (`src/thekka-sathi/ThekkaSathi`)
 *  - `/evaluation`  → Bid & Technical Evaluation (`src/evaluation/EvaluationApp`)
 */
test("portfolio renders at /", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /PMS/i }).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /Thekka Sathi/i }).first()).toBeVisible();
});

test("PMS renders at /pms", async ({ page }) => {
  await page.goto("/pms");
  // The PMS login portal (or its loading screen / dashboard) must appear —
  // never the portfolio or a 404. Check for PMS-specific CSS classes or
  // the loading portal text.
  await expect(
    page.locator(".ec-login-page, .gov-portal, .gov-workspace, .app-shell").first(),
  ).toBeVisible({ timeout: 20000 });
});

test("Thekka Sathi renders at /thekka-sathi", async ({ page }) => {
  await page.goto("/thekka-sathi");
  // Auth gate defaults to नेपाली सहज मोड — match the Nepali brand text too.
  await expect(page.getByText(/ठेक्का साथी|Thekka Sathi|Demo Sandbox|डेमो अभ्यास/i).first()).toBeVisible({ timeout: 20000 });
});

test("Bid Evaluation renders at /evaluation", async ({ page }) => {
  await openEvaluation(page);
  // The evaluation workspace header (src/evaluation/EvaluationWorkspace.tsx)
  // shows "Public Procurement Evaluation System" + the subtitle
  // "Public Procurement Bid Evaluation · Single Envelope System".
  await expect(page.getByText(/Public Procurement Evaluation System/i).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/Public Procurement Bid Evaluation/i).first()).toBeVisible();
});
