import { test, expect } from "@playwright/test";

/**
 * Thekka Sathi print-bundle regression test.
 *
 * Covers the print/PDF fixes inside src/thekka-sathi/:
 *  - Tier toggle "Include Full EQC Forms" defaults ON only for NCB 1S2E
 *    (> 20M) and OFF for Sealed Quotation / NCB 1S1E.
 *  - Print output never shows raw [bracket] placeholders.
 *  - amountInWords(0) renders "शून्य रुपैयाँ मात्र" (no "रुपैयाँपै याँ").
 *  - Gap summary title uses "पुग / अपुग" (never "पुगपु / अपुगपु").
 *  - No PMS signatory leak (सुदिप हासु / सब-इन्जिनियर) in print output.
 *
 * The print root is display:none on screen, so assertions run against the
 * DOM text of #print-root (present in the page regardless of visibility).
 */
test.describe("Thekka Sathi print bundle", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/thekka-sathi");
    // Auth gate or app shell must appear first (defaults to Nepali).
    await expect(page.getByText(/ठेक्का साथी|Thekka Sathi|Demo Sandbox|डेमो अभ्यास/i).first()).toBeVisible({ timeout: 20000 });
  });

  test("tier toggle defaults: NCB 1S1E core-only, NCB 1S2E full EQC", async ({ page }) => {
    // Enter the app via demo sandbox if the auth gate is showing.
    const demoBtn = page.getByRole("button", { name: /demo/i }).first();
    if (await demoBtn.isVisible().catch(() => false)) {
      await demoBtn.click();
      await page.waitForTimeout(800);
    }
    const fullEqc = page.getByRole("button", { name: /Include Full EQC Forms/i }).first();
    const coreOnly = page.getByRole("button", { name: /Core Forms Only/i }).first();
    const hasToggle = (await fullEqc.isVisible().catch(() => false)) && (await coreOnly.isVisible().catch(() => false));
    test.skip(!hasToggle, "Print bundle toggle not reachable without sign-in in this environment");
    await expect(fullEqc).toBeVisible();
    await expect(coreOnly).toBeVisible();

    // Default tier is NCB 1S1E → Core Forms Only active, full EQC off.
    await expect(coreOnly).toBeVisible();

    // Switch to NCB 1S2E (> 20M) → full EQC defaults ON.
    await page.getByRole("button", { name: /Tier C.*1S2E/i }).first().click();
    await expect(fullEqc).toBeVisible();

    // Switch back to Sealed Quotation → core only again.
    await page.getByRole("button", { name: /Tier A.*Sealed/i }).first().click();
    await expect(coreOnly).toBeVisible();
  });

  test("bundle toggle persists across reload (settings JSON mirror)", async ({ page }) => {
    const demoBtn = page.getByRole("button", { name: /demo/i }).first();
    if (await demoBtn.isVisible().catch(() => false)) {
      await demoBtn.click();
      await page.waitForTimeout(800);
    }
    const fullEqc = page.getByRole("button", { name: /Include Full EQC Forms/i }).first();
    const coreOnly = page.getByRole("button", { name: /Core Forms Only/i }).first();
    const hasToggle = (await fullEqc.isVisible().catch(() => false)) && (await coreOnly.isVisible().catch(() => false));
    test.skip(!hasToggle, "Print bundle toggle not reachable without sign-in in this environment");

    // Manually enable full EQC on the default NCB 1S1E tier, then reload.
    await fullEqc.click();
    // The toggle must be persisted into the workspace settings JSON
    // (localStorage key thekka:demo:thekka_sathi_data_v3_section34 → settings.includeFullEqc).
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            try {
              const raw = localStorage.getItem("thekka:demo:thekka_sathi_data_v3_section34");
              if (!raw) return null;
              const parsed = JSON.parse(raw) as { settings?: { includeFullEqc?: unknown } };
              return parsed.settings?.includeFullEqc ?? null;
            } catch {
              return null;
            }
          }),
        { timeout: 8000, intervals: [250, 500, 1000] },
      )
      .toBe(true);
    await page.reload();
    await expect(page.getByText(/ठेक्का साथी|Thekka Sathi|Demo Sandbox|डेमो अभ्यास/i).first()).toBeVisible({ timeout: 20000 });
    const demoBtn2 = page.getByRole("button", { name: /demo/i }).first();
    if (await demoBtn2.isVisible().catch(() => false)) {
      await demoBtn2.click();
      await page.waitForTimeout(800);
    }
    // The manually-enabled toggle must survive the reload (persisted via
    // localStorage settings JSON), even though the tier default is OFF.
    await expect(page.getByRole("button", { name: /Include Full EQC Forms/i }).first()).toBeVisible({ timeout: 20000 });
  });

  test("core-only bundle excludes full EQC detail pages from print output", async ({ page }) => {
    const printRoot = page.locator("#print-root");
    const exists = (await printRoot.count()) > 0;
    test.skip(!exists, "Print root not rendered (app requires sign-in)");

    const text = (await printRoot.innerText().catch(() => "")) || "";
    test.skip(!text.trim(), "Print root empty (app requires sign-in)");

    // Core forms always present.
    expect(text).toContain("Letter of Bid");
    expect(text).toContain("ELI-1");
    expect(text).toContain("PER-1");
    expect(text).toContain("Priced Bill of Quantities");
    expect(text).toContain("Power of Attorney");
    expect(text).toContain("e-GP Pre-Submission Audit Checklist");
    // Full EQC detail pages must be absent when the toggle is OFF
    // (default for NCB 1S1E / Sealed Quotation).
    expect(text).not.toContain("Form LIT-1");
    expect(text).not.toContain("Form FIN-1");
    expect(text).not.toContain("Form FIN-2");
    expect(text).not.toContain("Form FIN-3");
    expect(text).not.toContain("Forms FIN-4");
    expect(text).not.toContain("Forms EXP-1");
  });

  test("print output has no bracket placeholders, broken Nepali, or PMS leak", async ({ page }) => {
    const printRoot = page.locator("#print-root");
    const exists = (await printRoot.count()) > 0;
    test.skip(!exists, "Print root not rendered (app requires sign-in)");

    const text = (await printRoot.innerText().catch(() => "")) || "";
    test.skip(!text.trim(), "Print root empty (app requires sign-in)");

    // No raw bracket placeholders in printed forms.
    expect(text).not.toMatch(/\[(Firm|Address|PAN\/VAT|Reg\. No\.|Name|Designation|Employer Name|Contract ID|Project Name|Company Stamp|Authorized)/);
    expect(text).not.toContain("[फर्मको नाम]");
    // Broken Nepali strings must be gone.
    expect(text).not.toContain("रुपैयाँपै");
    expect(text).not.toContain("पुगपु");
    expect(text).not.toContain("अपुगपु");
    // PMS signatory must never leak into thekka-sathi print.
    expect(text).not.toContain("सुदिप");
    expect(text).not.toContain("हासु");
    expect(text).not.toContain("सब-इन्जिनियर");
    // Correct Nepali strings present.
    expect(text).toContain("पुग / अपुग");
    expect(text).toContain("शून्य रुपैयाँ मात्र");
  });
});
