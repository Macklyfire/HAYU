import { test, expect } from "@playwright/test";

test("Tier B qualification selection updates the evaluation tab", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("thekka-pro-ui-lang", "en"));
  await page.goto("/thekka-sathi");
  await page.getByRole("button", { name: /Enter Demo Sandbox/i }).click();

  await page.getByTitle("1. Letterhead", { exact: true }).click();
  await page.getByRole("button", { name: /Tier B — NCB 1S1E/ }).click();
  await page.getByRole("button", { name: /Without Qualification \(Normal Works\)/ }).click();

  const workspace = page.getByRole("main");
  const qualificationTab = workspace.getByRole("button", { name: "2. Qualification (EQC)", exact: true });
  const notice = workspace.getByText("NCB 1S1E Without Qualification — No qualification required", { exact: true });
  const analyzer = workspace.getByText(/Employer Requirement vs Bidder Status — EQC Gap Analyzer/);

  await qualificationTab.click();
  await expect(notice).toBeVisible();
  await expect(analyzer).toHaveCount(0);

  await workspace.getByRole("button", { name: "1. Letterhead", exact: true }).click();
  await page.getByRole("button", { name: /With Qualification \(Complex Works\)/ }).click();
  await qualificationTab.click();
  await expect(analyzer).toBeVisible();
  await expect(notice).toHaveCount(0);
});
