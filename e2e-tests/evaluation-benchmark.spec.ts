import { test, expect } from "@playwright/test";
import { openEvaluation } from "./fixtures/security-auth";

/**
 * Verified Dharakhola benchmark — loading the benchmark dataset must
 * reproduce the audited figures exactly:
 *  - Contract GRM/SIN/WORKS/NCB/01/083/084, estimate Rs. 6,097,892.07
 *  - 30% lower threshold Rs. 4,268,524.45
 *  - Mean Bid Rs. 5,565,245.66 over 5 eligible bidders
 *  - Rank 1: Jayabal Construction Pvt. Ltd., deviation Rs. 193,912.24
 */
test("verified benchmark reproduces mean bid and Rank 1", async ({ page }) => {
  await openEvaluation(page);

  await page.getByRole("button", { name: /Load Verified Benchmark/i }).click();

  // Formula Audit & Verification Panel (PPA 2083 Section 25(5a)/(5b)).
  await expect(page.getByText(/Formula Audit/i)).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/6,097,892\.07/).first()).toBeVisible();
  await expect(page.getByText(/4,268,524\.45/).first()).toBeVisible();
  await expect(page.getByText(/5,565,245\.66/).first()).toBeVisible();

  // Rank 1 bidder and its deviation (visible text, not the hidden <option>).
  await expect(page.locator("td:visible", { hasText: "Jayabal Construction Pvt. Ltd." }).first()).toBeVisible();
  await expect(page.getByText(/193,912\.24/).first()).toBeVisible();

  // Excel export downloads with live formulas.
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export to Excel/i }).first().click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Public-Procurement-Evaluation.xlsx");
});
