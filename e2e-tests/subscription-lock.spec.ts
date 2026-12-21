import { test, expect, type Page } from "@playwright/test";
import { mockPasswordAuth, testIdentity } from "./fixtures/security-auth";

/**
 * Subscription lock — expired Annual Pro plan & suspended accounts.
 *
 * Signs in with a mocked approved user and server profile through the app's login UI.
 * Verifies:
 *  1. The renewal modal auto-opens once on login with payment instructions.
 *  2. Dismissing it leaves the workspace usable (read-only data access).
 *  3. Header Print/Export buttons switch to their locked state.
 *  4. Clicking a locked button re-opens the renewal modal (not dead-disabled).
 */

async function seedAndLogin(page: Page, profile: Record<string, unknown>) {
  await mockPasswordAuth(page);
  await page.route("**/rest/v1/**", (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ json: pathname.endsWith("/contractor_profiles") ? [{
      id: testIdentity.id,
      user_id: testIdentity.id,
      email: testIdentity.email,
      firm_name_en: "Lock Test Construction Pvt. Ltd.",
      is_approved: true,
      is_active: true,
      plan: "annual_pro",
      ...profile,
    }] : [] });
  });
  await page.setViewportSize({ width: 1400, height: 900 });
  await page.addInitScript(() => localStorage.setItem("thekka-pro-ui-lang", "en"));
  await page.goto("/thekka-sathi");
  await page.getByLabel("Email").fill(testIdentity.email);
  await page.getByLabel("Password").fill("test-password");
  await page.getByRole("button", { name: /Login to Workspace/i }).click();
}

test("expired subscription locks print/export behind the renewal modal", async ({ page }) => {
  await seedAndLogin(page, {
    subscription_expires_at: new Date(Date.now() - 3 * 86400000).toISOString(),
  });

  // 1. Renewal modal auto-opens on login with payment instructions.
  const dialog = page.getByRole("dialog", { name: /Subscription locked/i });
  await expect(dialog).toBeVisible({ timeout: 20000 });
  await expect(dialog.getByText("Subscription Locked")).toBeVisible();
  await expect(dialog.getByText(/Your Annual Pro Plan has expired/i)).toBeVisible();
  await expect(dialog.getByText("Renew Annual Subscription")).toBeVisible();
  await expect(dialog.getByText(/sudiphayu@gmail\.com/)).toBeVisible();
  await expect(dialog.getByText(/eSewa · Khalti · Bank Transfer/)).toBeVisible();

  // 2. Dismiss → workspace stays usable (read-only), modal unmounts.
  await dialog.getByRole("button", { name: /Not Now/i }).click();
  await expect(dialog).toHaveCount(0);

  // 3. Header shows the expired badge and locked Print/Export buttons.
  await expect(page.getByText(/Pro Expired/i).first()).toBeVisible();
  const printBtn = page.getByRole("button", { name: /Print Locked/i });
  const exportBtn = page.getByRole("button", { name: /Export Locked/i });
  await expect(printBtn).toBeVisible();
  await expect(exportBtn).toBeVisible();

  // 4. Clicking a locked button re-opens the renewal modal (buttons stay
  //    clickable instead of being dead-disabled).
  await exportBtn.click();
  await expect(page.getByRole("dialog", { name: /Subscription locked/i })).toBeVisible();
  await page.getByRole("button", { name: /Not Now/i }).click();
  await expect(page.getByRole("dialog", { name: /Subscription locked/i })).toHaveCount(0);

  // Workspace navigation still works while locked (data stays readable).
  await page.getByRole("button", { name: /Firm Profile & 3-Step Vault/i }).click();
  await expect(page.getByText(/Annual Compliance Locker/).first()).toBeVisible();

  // A regular contractor must never see the Super Admin tenant-management
  // entry point; that control is gated to an active Super Admin role.
  await expect(page.getByRole("button", { name: /Super Admin/i })).toHaveCount(0);
});

test("suspended account locks print/export with the suspended notice", async ({ page }) => {
  // Suspension locks regardless of expiry — use a future expiry date to prove
  // the suspended branch alone triggers the lock.
  await seedAndLogin(page, {
    subscription_status: "suspended",
    subscription_expires_at: new Date(Date.now() + 300 * 86400000).toISOString(),
  });

  // Modal auto-opens with the suspended copy (not the expired copy).
  const dialog = page.getByRole("dialog", { name: /Subscription locked/i });
  await expect(dialog).toBeVisible({ timeout: 20000 });
  await expect(dialog.getByText("Subscription Locked")).toBeVisible();
  await expect(dialog.getByText(/suspended by the Super Admin/i)).toBeVisible();
  await expect(dialog.getByText(/sudiphayu@gmail\.com/)).toBeVisible();

  await dialog.getByRole("button", { name: /Not Now/i }).click();
  await expect(dialog).toHaveCount(0);

  // Header shows the suspended badge and locked buttons.
  await expect(page.getByText(/Suspended/i).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Print Locked/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Export Locked/i })).toBeVisible();

  // Locked Print button re-opens the modal.
  await page.getByRole("button", { name: /Print Locked/i }).click();
  await expect(page.getByRole("dialog", { name: /Subscription locked/i })).toBeVisible();
});
