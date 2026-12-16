import { test, expect } from "@playwright/test";

/**
 * Thekka Sathi Pro — "Live e-GP Tenders" tab (inside /thekka-sathi only):
 *  - Nepal e-GP (Bolpatra) Quick Access cards open externally in a new tab
 *    with rel="noopener noreferrer".
 *  - "My Tracked Tenders" (Bid Tracker): log a tender found on Bolpatra
 *    (IFB / Contract ID, Project Title, Procuring Entity, deadline,
 *    status) and see the automatic countdown badge.
 *  - Demo Sandbox mode persists to localStorage, so the flow is fully
 *    testable without a real account.
 */

async function enterDemo(page: import("@playwright/test").Page) {
  await page.goto("/thekka-sathi");
  await page
    .getByRole("button", { name: /डेमो अभ्यास|Demo Sandbox/i })
    .first()
    .click();
  await expect(page.getByTestId("thekka-install-app")).toBeVisible({ timeout: 20000 });
}

test("Live e-GP Tenders tab shows Bolpatra quick access cards opening in a new tab", async ({ page }) => {
  await enterDemo(page);

  await page.getByTestId("nav-live-egp").click();
  await expect(page.getByTestId("live-egp-tab")).toBeVisible({ timeout: 20000 });

  const projects = page.getByTestId("bolpatra-projects-card");
  await expect(projects).toBeVisible();
  await expect(projects).toHaveAttribute("href", "https://bolpatra.gov.np/projects");
  await expect(projects).toHaveAttribute("target", "_blank");
  await expect(projects).toHaveAttribute("rel", /noopener/);
  await expect(projects).toHaveAttribute("rel", /noreferrer/);

  const egp = page.getByTestId("bolpatra-egp-card");
  await expect(egp).toBeVisible();
  await expect(egp).toHaveAttribute("href", "https://bolpatra.gov.np/egp");
  await expect(egp).toHaveAttribute("target", "_blank");
  await expect(egp).toHaveAttribute("rel", /noopener/);
  await expect(egp).toHaveAttribute("rel", /noreferrer/);
  await expect(egp).toContainText(/Procurement Notices & e-GP Portal|खरिद सूचना र e-GP पोर्टल/);

  const notices = page.getByTestId("bolpatra-notices-card");
  await expect(notices).toBeVisible();
  await expect(notices).toHaveAttribute("href", "https://bolpatra.gov.np/notices");
  await expect(notices).toHaveAttribute("target", "_blank");
  await expect(notices).toHaveAttribute("rel", /noopener/);
  await expect(notices).toHaveAttribute("rel", /noreferrer/);
  await expect(notices).toContainText(/Published Notices|प्रकाशित सूचनाहरू/);
});

test("Bid Tracker: add a tender and see the countdown badge, then change status", async ({ page }) => {
  await enterDemo(page);
  await page.getByTestId("nav-live-egp").click();
  await expect(page.getByTestId("live-egp-tab")).toBeVisible({ timeout: 20000 });

  // Deadline 3 days from today → "warn" countdown badge.
  const deadline = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

  await page.getByTestId("tracked-contract-id").fill("GRM/NCB/Works/2082-83/07");
  await page.getByTestId("tracked-project-title").fill("Road blacktopping works — Golanjor");
  await page.getByTestId("tracked-entity").fill("Golanjor Rural Municipality");
  await page.getByTestId("tracked-deadline").fill(deadline);
  await page.getByTestId("tracked-add-btn").click();

  const row = page.getByTestId("tracked-tender-row").filter({ hasText: "GRM/NCB/Works/2082-83/07" });
  await expect(row).toBeVisible({ timeout: 20000 });
  await expect(row).toContainText("Road blacktopping works — Golanjor");
  await expect(row).toContainText("Golanjor Rural Municipality");
  await expect(row.getByTestId("tracked-countdown-badge")).toContainText(/3 दिन बाँकी|3 days left/);

  // Status change persists in the row.
  await row.getByTestId("tracked-row-status").selectOption("submitted");
  await expect(row.getByTestId("tracked-countdown-badge")).toContainText(/पेस भयो|Submitted/);

  // Local persistence (Demo Sandbox): reload keeps the tracked tender.
  await page.reload();
  await page.getByTestId("nav-live-egp").click();
  await expect(
    page.getByTestId("tracked-tender-row").filter({ hasText: "GRM/NCB/Works/2082-83/07" }),
  ).toBeVisible({ timeout: 20000 });
});

test("Bid Tracker: Bolpatra Link Auto-Fill populates the form, then Track Tender saves it", async ({ page }) => {
  // Mock the serverless route so the test is deterministic (no live scraping).
  await page.route("**/api/fetch-bolpatra", async (route) => {
    const body = JSON.parse(route.request().postData() || "{}");
    if (body.url === "https://bolpatra.gov.np/projects/partial-1") {
      await route.fulfill({
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            contract_id: "GRM/SIN/WORKS/NCB/01/083/084",
            project_title: null,
            procuring_entity: "Golanjor Rural Municipality",
            submission_deadline: null,
          },
        }),
      });
      return;
    }
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: {
          contract_id: "GRM/SIN/WORKS/NCB/01/083/084",
          project_title: "Road blacktopping works — Golanjor",
          procuring_entity: "Golanjor Rural Municipality",
          submission_deadline: "2026-02-15",
        },
      }),
    });
  });

  await enterDemo(page);
  await page.getByTestId("nav-live-egp").click();
  await expect(page.getByTestId("live-egp-tab")).toBeVisible({ timeout: 20000 });

  // Full auto-fill: all four fields land in the existing form inputs.
  await page.getByTestId("bolpatra-url-input").fill("https://bolpatra.gov.np/projects/12345");
  await page.getByTestId("bolpatra-autofill-btn").click();
  await expect(page.getByTestId("tracked-contract-id")).toHaveValue("GRM/SIN/WORKS/NCB/01/083/084", { timeout: 20000 });
  await expect(page.getByTestId("tracked-project-title")).toHaveValue("Road blacktopping works — Golanjor");
  await expect(page.getByTestId("tracked-entity")).toHaveValue("Golanjor Rural Municipality");
  await expect(page.getByTestId("tracked-deadline")).toHaveValue("2026-02-15");
  await expect(page.getByTestId("bolpatra-autofill-note")).toBeVisible();

  // The contractor reviews and clicks "+ Track Tender" as before.
  await page.getByTestId("tracked-add-btn").click();
  await expect(
    page.getByTestId("tracked-tender-row").filter({ hasText: "GRM/SIN/WORKS/NCB/01/083/084" }),
  ).toBeVisible({ timeout: 20000 });

  // Partial auto-fill: found fields fill in, the rest stay for manual entry.
  await page.getByTestId("bolpatra-url-input").fill("https://bolpatra.gov.np/projects/partial-1");
  await page.getByTestId("bolpatra-autofill-btn").click();
  await expect(page.getByTestId("tracked-contract-id")).toHaveValue("GRM/SIN/WORKS/NCB/01/083/084", { timeout: 20000 });
  await expect(page.getByTestId("tracked-entity")).toHaveValue("Golanjor Rural Municipality");
  await expect(page.getByTestId("tracked-project-title")).toHaveValue("");
  await expect(page.getByTestId("bolpatra-autofill-note")).toContainText(/Partial|आंशिक/);
});
