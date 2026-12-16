import { test, expect } from "@playwright/test";

/**
 * 3-Stage Compliance Locker — mandatory PDF gating (smoke + flow).
 *
 * Enters the workspace via Demo Sandbox (or the harness test user),
 * opens Master Vault Step 2, verifies the exact red PDF-missing warnings,
 * uploads the Renewed License PDF, and confirms the e-GP checklist stays
 * blocked from "100% Bid Ready" while vault PDFs are missing.
 */
test("vault Step 2 requires actual PDFs and blocks e-GP bid-ready until uploaded", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  // The app defaults to नेपाली सहज मोड; pin English UI so the English
  // labels asserted below match (persisted key read by Main.tsx).
  await page.addInitScript(() => {
    try { localStorage.setItem("thekka-pro-ui-lang", "en"); } catch { /* ignore */ }
  });
  await page.goto("/thekka-sathi");
  await page.waitForLoadState("networkidle").catch(() => { /* SPA may keep sockets open */ });

  // Auth gate → Demo Sandbox (skip if harness already signed in).
  const demoBtn = page.getByRole("button", { name: /Enter Demo Sandbox|डेमो अभ्यास/i }).first();
  if (await demoBtn.isVisible().catch(() => false)) {
    await demoBtn.click();
  }

  // Sidebar vault entry (redesigned) → vault opens on Step 1; Step 2 is the
  // Annual Compliance Locker.
  await page.getByRole("button", { name: /Firm Profile & 3-Step Vault/i }).click({ timeout: 15000 });
  await page.getByText(/Annual Compliance Locker/).first().click();

  // Stage 1: missing-PDF warning is visible before upload.
  await expect(page.getByText("Stage 1 — License Renewal")).toBeVisible();
  await expect(page.getByText("⚠️ License Renewal PDF Missing — Non-Responsive Risk").first()).toBeVisible();

  // Upload a small PDF as the Renewed License & Renewal Receipt.
  const pdfBuffer = Buffer.from(
    "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
    "utf8",
  );
  const licenseInput = page.locator('input[type="file"][aria-label*="Renewed License"]').first();
  await licenseInput.setInputFiles({ name: "renewed-license.pdf", mimeType: "application/pdf", buffer: pdfBuffer });

  // Stage 1 flips to uploaded & ready with View PDF / Replace File actions.
  await expect(page.getByText("✅ Uploaded & Ready").first()).toBeVisible();
  await expect(page.getByRole("button", { name: /View PDF/i }).first()).toBeVisible();

  // Stage 2 (tax) still warns — PDF is mandatory there too.
  await expect(page.getByText(/Tax Clearance \/ Return Evidence PDF Missing/i).first()).toBeVisible();

  // e-GP checklist: bid-ready stays blocked while vault PDFs are missing.
  // The e-GP checklist is a sidebar workspace button (not a Radix tab).
  await page.getByRole("button", { name: /e-GP Audit Checklist/i }).first().click();
  await expect(page.getByText(/100% BID READY BLOCKED/i)).toBeVisible();
  await expect(page.getByText(/Vault PDF Missing/i).first()).toBeVisible();
});
