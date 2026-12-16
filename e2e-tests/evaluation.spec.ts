import { test, expect } from "@playwright/test";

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
  await page.goto("/evaluation");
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

  // Clicking the hero launch button opens the workspace.
  await page.getByRole("button", { name: /Launch Bid Evaluation/i }).first().click();
  await expect(page).toHaveURL(/\/evaluation/, { timeout: 20000 });
  await expect(page.getByText(/Public Procurement Evaluation System/i).first()).toBeVisible({ timeout: 20000 });
});

test("BOQ import: sample template download and smart CSV upload", async ({ page }) => {
  await page.goto("/evaluation");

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
