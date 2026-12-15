import { test, expect } from "@playwright/test";

/**
 * e-GP checklist inline signed-URL previews + renewal-overlay regression.
 *
 * 1. After entering Demo Sandbox the workspace must be fully interactive
 *    (the subscription renewal overlay must NOT render a blocking backdrop
 *    while the plan is active).
 * 2. Uploading the Renewed License PDF in Master Vault Step 2 makes the
 *    matching e-GP checklist row show "Preview PDF"; clicking it renders
 *    the document inline (iframe for PDFs) without leaving the page.
 */
test("e-GP checklist shows inline PDF preview for uploaded vault documents", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.goto("/thekka-sathi");
  await page.waitForLoadState("networkidle").catch(() => { /* SPA may keep sockets open */ });

  // Auth gate → Demo Sandbox (skip if harness already signed in).
  const demoBtn = page.getByRole("button", { name: /Enter Demo Sandbox/i });
  if (await demoBtn.isVisible().catch(() => false)) {
    await demoBtn.click();
  }

  // Regression: with an active plan the renewal modal must not block the UI —
  // tab navigation has to work immediately after login.
  await page.getByText(/Master Vault \(6-Step\)/).click({ timeout: 15000 });
  await page.getByText(/Annual Compliance Locker/).first().click();
  await expect(page.getByText("Stage 1 — License Renewal")).toBeVisible();

  // Upload a small PDF as the Renewed License & Renewal Receipt.
  const pdfBuffer = Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
    "utf8",
  );
  const licenseInput = page.locator('input[type="file"][aria-label*="Renewed License"]').first();
  await licenseInput.setInputFiles({ name: "renewed-license.pdf", mimeType: "application/pdf", buffer: pdfBuffer });
  await expect(page.getByText("✅ Uploaded & Ready").first()).toBeVisible();

  // e-GP checklist: other vault PDFs are still missing, but the license row
  // auto-synced the upload and now offers an inline preview.
  await page.getByRole("tab", { name: /e-GP Submission Checklist/ }).click();
  await expect(page.getByText(/Vault PDF Missing/i).first()).toBeVisible();
  await expect(page.getByText("✅ Uploaded & Ready").first()).toBeVisible();

  const previewBtn = page.getByTestId("egp-preview-businessLicense");
  await expect(previewBtn).toBeVisible();
  // Center the button in the viewport before clicking — the row sits far
  // below the fold and a plain auto-scroll can leave it covered by the
  // sticky app header, which makes Playwright's click hang on actionability.
  await previewBtn.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await previewBtn.click();

  // The preview opens inline: the toggle flips to "Hide Preview" and the
  // preview panel (with the document frame titled by file name) is mounted.
  // (Asserting the toggle/panel rather than iframe visibility — headless
  // Edge may never paint the built-in PDF viewer, which would false-timeout.)
  await expect(previewBtn).toHaveText(/Hide Preview/i);
  await expect(page.getByTestId("egp-preview-panel-businessLicense")).toBeVisible();
  await expect(page.locator('iframe[title="renewed-license.pdf"]')).toHaveCount(1);
});
