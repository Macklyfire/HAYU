import { test, expect } from "@playwright/test";

/**
 * Hero dual-system showcase — the landing page (`/`) must present PMS and
 * Thekka Sathi Pro equally:
 *  - Hero heading "Sub-Engineer & Software Developer" renders fully (no
 *    clipping of "Developer" by the right-side preview card).
 *  - "Launch Thekka Sathi" button sits next to "Download CV" / "Launch PMS".
 *  - The macOS preview window has a PMS ⇄ Thekka Sathi Pro switcher; the
 *    Thekka tab shows the contractor dashboard (KPIs, vault pills,
 *    two-envelope checklist) and updates the URL + caption.
 *  - Selected Work shows both flagship systems with launch buttons.
 */
test("hero heading is not clipped by the preview card", async ({ page }) => {
  await page.goto("/");
  const heading = page.getByRole("heading", { name: /Sub-Engineer & Software Developer/i });
  await expect(heading).toBeVisible({ timeout: 20000 });

  const headingBox = await heading.boundingBox();
  const preview = page.locator(".pf-browser").first();
  const previewBox = await preview.boundingBox();
  expect(headingBox).not.toBeNull();
  expect(previewBox).not.toBeNull();
  // The heading must end before the preview card begins (no overlap/clipping).
  expect(headingBox!.x + headingBox!.width).toBeLessThanOrEqual(previewBox!.x + 1);
});

test("hero shows Launch Thekka Sathi next to Download CV and Launch PMS", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /Download CV/i }).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("button", { name: /Launch PMS/i }).first()).toBeVisible();
  // Hero Thekka button is labelled in Nepali: "Launch ठेक्का साथी Pro".
  await expect(page.getByRole("button", { name: /Launch ठेक्का साथी Pro/i }).first()).toBeVisible();
});

test("hero switcher toggles between PMS and Thekka Sathi Pro previews", async ({ page }) => {
  await page.goto("/");

  // Default tab: PMS (Palika) with the demo-pms URL and PMS caption.
  await expect(page.getByRole("tab", { name: /PMS \(Palika\)/i })).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".pf-browser-url")).toContainText("demo-pms.sudiphayu.com.np");
  await expect(page.locator(".pf-hero-visual-caption")).toContainText(
    "Live preview — Demo Rural Municipality PMS Executive Dashboard",
  );

  // Switch to Thekka Sathi Pro (Contractor).
  await page.getByRole("tab", { name: /ठेक्का साथी Pro \(Contractor\)/i }).click();
  await expect(page.locator(".pf-browser-url")).toContainText("thekka-sathi.sudiphayu.com.np");
  await expect(page.locator(".pf-hero-visual-caption")).toContainText(
    "Live preview — Thekka Sathi Pro Contractor Compliance & Bid SaaS",
  );

  // Rich contractor dashboard content (KPI label + value render as
  // separate elements inside each card). Scope to the hero browser frame —
  // the same mockup also appears in the Selected Work card below.
  const heroPreview = page.locator(".pf-browser").first();
  await expect(heroPreview.locator(".pf-thekka-dash-kpi", { hasText: "Qualification" })).toContainText("PASS (100%)");
  await expect(heroPreview.locator(".pf-thekka-dash-kpi", { hasText: "Best-3 AACT" })).toContainText("रु. 8.45 Cr");
  await expect(heroPreview.locator(".pf-thekka-dash-kpi", { hasText: "Bid Capacity" })).toContainText("रु. 24.8 Cr");
  await expect(heroPreview.getByText("License Renewed ✅")).toBeVisible();
  await expect(heroPreview.getByText("Tax Clearance ✅")).toBeVisible();
  await expect(heroPreview.getByText("Audit FIN-1/2 ✅")).toBeVisible();
  await expect(heroPreview.getByText(/PPMO e-GP Two-Envelope Checklist/i)).toBeVisible();
  await expect(heroPreview.getByText(/Section III/i).first()).toBeVisible();

  // Clicking the preview opens Thekka Sathi.
  await page.locator(".pf-browser").first().click();
  await expect(page).toHaveURL(/\/thekka-sathi/, { timeout: 20000 });
});

test("footer and contact CTA link to both systems", async ({ page }) => {
  await page.goto("/");

  // Footer links — both systems sit side by side. The Thekka footer
  // button is labelled in Nepali: "ठेक्का साथी Pro".
  const footer = page.locator(".pf-footer");
  await expect(footer.getByRole("button", { name: /PMS Portal/i })).toBeVisible({ timeout: 20000 });
  await expect(footer.getByRole("button", { name: /ठेक्का साथी Pro/i })).toBeVisible();

  // Contact CTA banner — "Open ठेक्का साथी Pro" next to "Open PMS".
  // exact:true disambiguates from the Selected Work card, whose
  // role="button" aria-label also starts with "Open ठेक्का साथी Pro".
  await page.locator("#contact").scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /Open PMS/i })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open ठेक्का साथी Pro", exact: true })).toBeVisible();

  // FAQ intro — "Try Thekka Sathi Pro" next to "Try the live PMS".
  await page.getByRole("heading", { name: /Frequently asked questions/i }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: /Try the live PMS/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Try Thekka Sathi Pro/i })).toBeVisible();
});

test("selected work showcases both PMS and Thekka Sathi Pro", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { name: /Turning field experience into real outcomes/i }).scrollIntoViewIfNeeded();

  // Selected Work cards are CMS-driven; match the current CMS default titles.
  await expect(page.getByText(/योजना व्यवस्थापन प्रणाली \(PMS — Municipal GovTech\)/i).first()).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/ठेक्का साथी Pro \(Thekka Sathi Pro — Contractor B2B SaaS\)/i).first()).toBeVisible();
  // Selected Work Thekka card button is labelled "Launch ठेक्का साथी Pro".
  await expect(page.getByRole("button", { name: /Launch ठेक्का साथी Pro/i }).last()).toBeVisible();
});
