import { test, expect } from "@playwright/test";

/**
 * Official Nepali Contractor Application Generator (नेपाली निवेदन जेनेरेटर)
 * inside Thekka Sathi Pro — src/thekka-sathi/TabsNepaliApplications.tsx.
 *
 * Covers:
 *  - The "नेपाली निवेदन (Applications)" tab is reachable from the sidebar
 *    (Active Tender Workspace) and renders the generator.
 *  - Default salutation is श्री प्रमुख प्रशासकीय अधिकृत ज्यू and can be
 *    switched to श्री कार्यालय प्रमुख ज्यू.
 *  - All 11 official templates are selectable; the running-bill template
 *    generates a Nepali body mentioning photos & lab reports.
 *  - Amount fields show auto Nepali words (amountInWords).
 *  - The A4 preview shows the centered विषय subject line.
 */
test.describe("Thekka Sathi Nepali Applications generator", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/thekka-sathi");
    // The auth gate defaults to नेपाली सहज मोड — match the Nepali demo
    // button text (and the English fallback) rather than the brand line.
    const demoBtn = page.getByRole("button", { name: /Demo Sandbox|डेमो अभ्यास/i }).first();
    await expect(demoBtn).toBeVisible({ timeout: 20000 });
    await demoBtn.click();
    await page.waitForTimeout(800);
  });

  test("tab opens from sidebar with default salutation and 11 templates", async ({ page }) => {
    const sidebarTab = page.locator("aside").getByRole("button", { name: /नेपाली निवेदन/ }).first();
    await expect(sidebarTab).toBeVisible({ timeout: 20000 });
    await sidebarTab.click();

    // Generator header + default salutation (Municipalities / Rural Municipalities).
    await expect(page.getByText(/नेपाली निवेदन जेनेरेटर|Nepali Application Generator/).first()).toBeVisible();
    await expect(page.getByText("श्री प्रमुख प्रशासकीय अधिकृत ज्यू,").first()).toBeVisible();

    // All 11 official templates are selectable.
    const expectedTemplates = [
      "सम्झौता सम्बन्धमा",
      "रनिङ बिल भुक्तानी सम्बन्धमा",
      "फाइनल बिल भुक्तानी सम्बन्धमा",
      "पेस्की रकम (Mobilization Advance) सम्बन्धमा",
      "दररेट पेस सम्बन्धमा",
      "धरौटी (Bid Bond) फुकुवा सम्बन्धमा",
      "रिटेन्सन (Retention) फुकुवा सम्बन्धमा",
      "रिटेन्सन (Retention) ग्यारेन्टी पत्र बनाइदिने सम्बन्धमा",
      "रिटेन्सन (Retention) रकम भुक्तानी सम्बन्धमा",
      "निर्माण कार्यको म्याद थप सम्बन्धमा",
      "निर्माण कार्य सम्पन्न प्रमाणपत्र उपलब्ध गराइदिने सम्बन्धमा",
    ];
    for (const title of expectedTemplates) {
      await expect(page.getByRole("button", { name: new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) }).first()).toBeVisible();
    }
  });

  test("running bill template generates body with photos & lab reports", async ({ page }) => {
    await page.locator("aside").getByRole("button", { name: /नेपाली निवेदन/ }).first().click();
    await page.getByRole("button", { name: /रनिङ बिल भुक्तानी सम्बन्धमा/ }).first().click();

    // Subject line in the A4 preview.
    await expect(page.getByText(/विषय:- .*रनिङ बिल भुक्तानी सम्बन्धमा/).first()).toBeVisible();

    // Editable body mentions attached photos & lab reports.
    const body = page.getByTestId("nepali-application-body");
    await expect(body).toBeVisible();
    await expect(body).toHaveValue(/तस्बिरहरू र प्रयोगशाला परीक्षण प्रतिवेदन/);
    await expect(body).toHaveValue(/पहिलो रनिङ बिल/);
  });

  test("salutation can switch to कार्यालय प्रमुख and amount shows Nepali words", async ({ page }) => {
    await page.locator("aside").getByRole("button", { name: /नेपाली निवेदन/ }).first().click();

    // Switch salutation via the Radix select (first combobox on the tab).
    // The trigger shows the selected label; the preview salutation line
    // ends with a comma, so match the option by its exact label text.
    await page.getByRole("combobox").first().click();
    await page.getByRole("option", { name: "श्री कार्यालय प्रमुख ज्यू", exact: true }).click();
    await expect(page.getByText("श्री कार्यालय प्रमुख ज्यू,").first()).toBeVisible();

    // Bid-bond template: numeric amount auto-renders Nepali words.
    await page.getByRole("button", { name: /धरौटी \(Bid Bond\) फुकुवा सम्बन्धमा/ }).first().click();
    await page.getByPlaceholder("जस्तै 500000").fill("500000");
    await expect(page.getByText(/लाख रुपैयाँ मात्र/).first()).toBeVisible();
  });
});
