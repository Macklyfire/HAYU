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

  // Auth gate → Demo Sandbox (skip if harness already signed in). Wait for
  // whichever renders first — NOT networkidle: the SPA keeps sockets open,
  // so networkidle can burn the entire test budget on a cold start.
  const demoBtn = page.getByRole("button", { name: /Enter Demo Sandbox/i });
  await Promise.race([
    demoBtn.waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined),
    page.getByText(/Master Vault \(6-Step\)/).waitFor({ state: "visible", timeout: 15000 }).catch(() => undefined),
  ]);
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

  // e-GP checklist: the license row now offers an inline preview.
  await page.getByRole("tab", { name: /e-GP Submission Checklist/ }).click();
  await expect(page.getByText(/Vault PDF Missing/i).first()).toBeVisible({ timeout: 10000 }); // other PDFs still missing

  const previewBtn = page.getByRole("button", { name: /Preview PDF/i }).first();
  await expect(previewBtn).toBeVisible({ timeout: 10000 });
  await previewBtn.click();

  // The document renders inline (iframe titled with the file name).
  await expect(page.locator('iframe[title="renewed-license.pdf"]')).toBeVisible({ timeout: 10000 });
  await expect(page.getByRole("button", { name: /Hide Preview/i }).first()).toBeVisible({ timeout: 10000 });
});
