import { test, expect, type Page } from "@playwright/test";

/**
 * Subscription lock — expired Annual Pro plan & suspended accounts.
 *
 * Signs in with the harness test user through the app's own login UI with a
 * profile pre-seeded in localStorage (the bootstrap falls back to the local
 * profile when no remote row exists, then the lock check fires).
 * Verifies:
 *  1. The renewal modal auto-opens once on login with payment instructions.
 *  2. Dismissing it leaves the workspace usable (read-only data access).
 *  3. Header Print/Export buttons switch to their locked state.
 *  4. Clicking a locked button re-opens the renewal modal (not dead-disabled).
 */

function baseProfile(email: string, overrides: Record<string, unknown>) {
  return {
    id: "",
    userId: null,
    email,
    firmNameEn: "Lock Test Construction Pvt. Ltd.",
    firmNameNp: "",
    address: "",
    proprietorName: "",
    proprietorDesignation: "",
    phone: "",
    emailContact: email,
    panVatNo: "",
    registrationNo: "",
    registrationDate: "",
    licenseClass: "C",
    bolpatraId: "",
    letterheadHeader: "",
    letterheadFooter: "",
    signatureDataUrl: null,
    stampDataUrl: null,
    licenseRenewalFy: "2082/83",
    licenseRenewalStatus: "Renewed",
    licenseExpiryDate: "",
    licenseRenewalDoc: null,
    taxClearanceFy: "2081/82",
    taxEvidenceType: "Tax Clearance Certificate",
    taxExpiryDate: "",
    taxDoc: null,
    auditFy: "2081/82",
    auditStatus: "Audited & Updated",
    auditDoc: null,
    auditAssets: "",
    auditLiabilities: "",
    auditNetWorth: "",
    auditTurnoverExclVat: "",
    companyRegDoc: null,
    vatPanDoc: null,
    signatoryDoc: null,
    plan: "annual_pro",
    subscriptionStatus: "active",
    subscriptionExpiresAt: null,
    planExpiresAt: null,
    isActive: true,
    personnel: [],
    equipment: [],
    letterheadJson: null,
    complianceJson: null,
    financialsJson: null,
    experiencesJson: null,
    runningContractsJson: null,
    litigationsJson: null,
    personnelJson: null,
    equipmentJson: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}

/** Seed the profile in localStorage, then sign in via the app's login UI. */
async function seedAndLogin(page: Page, profile: Record<string, unknown>) {
  const email = process.env.DYAD_TEST_USER_EMAIL!;
  const password = process.env.DYAD_TEST_USER_PASSWORD!;

  await page.setViewportSize({ width: 1400, height: 900 });
  await page.addInitScript((p) => {
    try {
      localStorage.setItem("thekka_pro_profile", JSON.stringify(p));
      // The app defaults to नेपाली सहज मोड; pin English UI so the English
      // labels asserted below match (persisted key read by Main.tsx).
      localStorage.setItem("thekka-pro-ui-lang", "en");
    } catch { /* ignore */ }
  }, profile);

  await page.goto("/thekka-sathi");
  await page.waitForLoadState("networkidle").catch(() => { /* SPA may keep sockets open */ });

  // Real (non-demo) session — the subscription lock only applies to
  // authenticated accounts; demo mode never locks.
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: /Login to Workspace/i }).click();
}

test("expired subscription locks print/export behind the renewal modal", async ({ page }) => {
  test.skip(!process.env.DYAD_TEST_USER_EMAIL || !process.env.DYAD_TEST_USER_PASSWORD,
    "Harness test user not provisioned for this run");

  await seedAndLogin(page, baseProfile(process.env.DYAD_TEST_USER_EMAIL!, {
    subscriptionExpiresAt: new Date(Date.now() - 3 * 86400000).toISOString(),
  }));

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
  // entry point; that control is gated to sudiphayu@gmail.com only.
  await expect(page.getByRole("button", { name: /Super Admin/i })).toHaveCount(0);
});

test("suspended account locks print/export with the suspended notice", async ({ page }) => {
  test.skip(!process.env.DYAD_TEST_USER_EMAIL || !process.env.DYAD_TEST_USER_PASSWORD,
    "Harness test user not provisioned for this run");

  // Suspension locks regardless of expiry — use a future expiry date to prove
  // the suspended branch alone triggers the lock.
  await seedAndLogin(page, baseProfile(process.env.DYAD_TEST_USER_EMAIL!, {
    subscriptionStatus: "suspended",
    subscriptionExpiresAt: new Date(Date.now() + 300 * 86400000).toISOString(),
  }));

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
