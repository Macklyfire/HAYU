import { test, expect } from "@playwright/test";
import { openEvaluation } from "./fixtures/security-auth";

/**
 * Bid & Technical Evaluation System — the fourth module under `src/`
 * (`src/evaluation/`) must render at `/evaluation`:
 *  - The workspace header shows the Official English system title and the
 *    single-envelope subtitle.
 *  - The letterhead defaults to the neutral "Demo Rural Municipality"
 *    profile (editable via Office Header Settings).
 *  - The document title is "Bid & Technical Evaluation System | Sudip Hayu".
 *  - The portfolio links to it from the header, hero, flagship showcase,
 *    Selected Work card, FAQ, contact CTA and footer.
 */
test("evaluation workspace renders at /evaluation", async ({ page }) => {
  await openEvaluation(page);
  await expect(page.getByText(/Public Procurement Evaluation System/i).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/Public Procurement Bid Evaluation/i).first()).toBeVisible();
  await expect(page.getByText(/Demo Rural Municipality/i).first()).toBeVisible();
  await expect(page.getByText(/Office of the Rural Municipal Executive/i).first()).toBeVisible();
  await expect(page).toHaveTitle("Bid & Technical Evaluation System | Sudip Hayu");
});

test("portfolio links to the evaluation system", async ({ page }) => {
  await page.goto("/");

  // Header + hero launch buttons.
  await expect(page.getByRole("button", { name: /Bid Evaluation/i }).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /Launch Bid Evaluation/i }).first()).toBeVisible();

  // Flagship showcase — third card with its own launch button.
  await page.getByRole("heading", { name: /Three systems\. One engineering brain\./i }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /Launch Bid Evaluation System/i }).first()).toBeVisible();

  // Selected Work card (CMS-driven) + footer link.
  await expect(page.getByText(/Bid & Technical Evaluation System/i).first()).toBeVisible();
  await expect(page.locator(".pf-footer").getByRole("button", { name: /Bid Evaluation System/i })).toBeVisible();

  // Anonymous visitors land on the evaluation sign-in screen.
  await page.getByRole("button", { name: /Launch Bid Evaluation/i }).first().click();
  await expect(page).toHaveURL(/\/evaluation/, { timeout: 20000 });
  await expect(page.getByRole("button", { name: "Sign In", exact: true })).toBeVisible();
});

test("BOQ import: sample template download and smart CSV upload", async ({ page }) => {
  await openEvaluation(page);

  // Step 3 — Rate Comparison Chart.
  await page.getByRole("button", { name: /Rate Comparison Chart/i }).click();
  await expect(page.getByRole("button", { name: /Download Sample BOQ/i })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /Replace existing/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Append$/i })).toBeVisible();

  // The sample template downloads as an .xlsx file.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download Sample BOQ/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Sample-BOQ-Template.xlsx");

  // Upload a CSV with a title row above the header (auto-detection), a
  // Provisional Sum row, comma-formatted numbers, and a Total row that
  // must be filtered out — 3 valid items should be imported.
  const csv = [
    "Demo Rural Municipality - BOQ,,,,",
    "Section,Description,Unit,Quantity,Official Rate",
    "A,Provisional Sum for Contingencies,LS,1,\"50,000\"",
    "B,Test excavation item XYZ,m3,200,\"1,800\"",
    "B,Test masonry item XYZ,m3,150,\"2,400\"",
    ",Total,,,",
  ].join("\n");
  await page.locator('input[accept=".xlsx,.xls,.csv"]').setInputFiles({
    name: "boq.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText(/Imported 3 BOQ items successfully/i)).toBeVisible({ timeout: 20000 });
  await expect(page.locator('input[value="Test excavation item XYZ"]')).toBeVisible();
});

test("rate comparison numeric inputs have no sticky leading zero", async ({ page }) => {
  await openEvaluation(page);

  // Step 3 — Rate Comparison Chart (sample data loads by default).
  await page.getByRole("button", { name: /Rate Comparison Chart/i }).click();
  await expect(page.getByText(/Official PE Rate/i).first()).toBeVisible({ timeout: 20000 });

  // Quantity / Official PE Rate cells: clearing shows placeholder "0"
  // (visually empty, no stuck 0), and typing replaces cleanly — no "01500".
  const qtyInput = page.locator('input[type="number"].w-20').first();
  await expect(qtyInput).toBeVisible();
  await qtyInput.fill("");
  await expect(qtyInput).toHaveValue("");
  await expect(qtyInput).toHaveAttribute("placeholder", "0");
  await qtyInput.fill("1500");
  await expect(qtyInput).toHaveValue("1500");

  const rateInput = page.locator('input[type="number"].w-24').first();
  await rateInput.fill("");
  await expect(rateInput).toHaveValue("");
  await expect(rateInput).toHaveAttribute("placeholder", "0");
  await rateInput.fill("1800");
  await expect(rateInput).toHaveValue("1800");

  // Bidder rate cells (aria-label "Quoted rate"): same empty-on-zero behavior.
  // Section A cells are read-only (fixed to Official PE Rate), so target the
  // first editable Section B bidder rate.
  const bidderRate = page.locator('input[aria-label="Quoted rate"]:not([readonly])').first();
  await expect(bidderRate).toBeVisible();
  await bidderRate.fill("");
  await expect(bidderRate).toHaveValue("");
  await expect(bidderRate).toHaveAttribute("placeholder", "0");
  await bidderRate.fill("14500");
  await expect(bidderRate).toHaveValue("14500");

  // Discount input: same empty-on-zero behavior.
  const discountInput = page.locator('input[type="number"].w-28').first();
  await expect(discountInput).toBeVisible();
  await discountInput.fill("");
  await expect(discountInput).toHaveValue("");
  await expect(discountInput).toHaveAttribute("placeholder", "0");
  await discountInput.fill("25000");
  await expect(discountInput).toHaveValue("25000");
});

test("unreviewed legacy evaluation approval remains pending", async ({ page }) => {
  await openEvaluation(page, false);
  await expect(page.getByText("Verification Pending", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Refresh Status" }).click();
  await expect(page.getByText("Verification Pending", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Rate Comparison Chart/i })).toHaveCount(0);
});
