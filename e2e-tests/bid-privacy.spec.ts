import { test, expect } from "@playwright/test";
import { mockPasswordAuth, testIdentity } from "./fixtures/security-auth";

const published = "TS-aed70b51-1e93-4de6-bdb9-2224ae67ab2f";

test("public verification ignores legacy details and trusts only a boolean server result", async ({ page }) => {
  const legacy = Buffer.from(JSON.stringify({ q: "7499999", f: "Private Bidder" })).toString("base64url");
  const requests: string[] = [];
  await page.route("**/rest/v1/rpc/**", async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    const input = route.request().postDataJSON() as { p_code: string };
    return route.fulfill({ json: input.p_code === published });
  });
  await page.goto(`/thekka-sathi?verify=TS-LEGACY-7BB20CD48D7E&data=${legacy}`);
  await expect(page.getByRole("heading", { name: "Not independently verified" })).toBeVisible();
  await expect(page).toHaveURL(/\?verify=TS-LEGACY-7BB20CD48D7E$/);
  await expect(page.getByText("Private Bidder")).toHaveCount(0);
  expect(requests).toEqual([]);

  await page.goto(`/thekka-sathi?verify=${published}`);
  await expect(page.getByRole("heading", { name: "Verified reference" })).toBeVisible();
  await expect(page.getByText(/does not confirm the contents/i)).toBeVisible();
  expect(requests).toEqual(["/rest/v1/rpc/check_published_bid_reference"]);
});

test("printing generates a reference-only QR and does not publish bid data", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("thekka-pro-ui-lang", "en");
    window.print = () => document.body.setAttribute("data-test-printed", "true");
  });
  const publishedRequests: string[] = [];
  await page.route("**/rest/v1/verified_documents**", (route) => {
    publishedRequests.push(route.request().method());
    return route.fulfill({ json: [] });
  });
  await page.goto("/thekka-sathi");
  await page.getByRole("button", { name: /Enter Demo Sandbox/i }).click();
  await page.getByRole("button", { name: "Create New Tender", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input").first().fill("Private bidding draft");
  await dialog.getByRole("button", { name: "Create Tender", exact: true }).click();
  await page.getByRole("button", { name: /Print this tender/i }).click();
  await expect(page.locator("body")).toHaveAttribute("data-test-printed", "true");
  const qr = page.getByRole("img", { name: /QR verification code for/i, includeHidden: true });
  const label = await qr.getAttribute("aria-label");
  const url = new URL(label!.replace("QR verification code for ", ""));
  expect([...url.searchParams.keys()]).toEqual(["verify"]);
  expect(url.searchParams.get("verify")).toMatch(/^TS-[\da-f-]{36}$/);
  expect(publishedRequests).toEqual([]);
});

test("a verified contractor cannot inherit another account, the demo, or legacy drafts", async ({ page }) => {
  await page.addInitScript(({ userId }) => {
    localStorage.setItem("thekka-pro-ui-lang", "en");
    const draft = (projectName: string) => JSON.stringify([{ id: "draft", projectName }]);
    localStorage.setItem("thekka_pro_tenders", draft("Legacy confidential draft"));
    localStorage.setItem("thekka:demo:thekka_pro_tenders", draft("Demo unrelated draft"));
    localStorage.setItem("thekka:account:other:thekka_pro_tenders", draft("Other account confidential draft"));
    localStorage.setItem(`thekka:account:${userId}:thekka_pro_tenders`, draft("Verified account draft"));
  }, { userId: testIdentity.id });
  await mockPasswordAuth(page);
  await page.route("**/rest/v1/**", (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ json: pathname.endsWith("/contractor_profiles") ? [{ user_id: testIdentity.id, is_approved: true }] : [] });
  });
  await page.goto("/thekka-sathi");
  await page.getByLabel("Email").fill(testIdentity.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: /Login to Workspace/i }).click();
  await expect(page.getByText("Verified account draft", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Legacy confidential draft|Other account confidential draft|Demo unrelated draft/)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("thekka_pro_tenders"))).toBeNull();

  await page.getByRole("button", { name: "Sign Out", exact: true }).click();
  await page.getByRole("button", { name: /Enter Demo Sandbox/i }).click();
  await expect(page.getByText("Demo unrelated draft", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Verified account draft|Legacy confidential draft|Other account confidential draft/)).toHaveCount(0);
});
