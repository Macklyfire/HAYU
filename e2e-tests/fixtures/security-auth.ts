import type { Page } from "@playwright/test";

export const testIdentity = {
  id: "a106da3e-628a-4e79-82d7-4fd1277dd351",
  email: "contractor@example.test",
  aud: "authenticated",
  role: "authenticated",
  app_metadata: { provider: "email" },
  user_metadata: {},
  created_at: "2025-01-01T00:00:00Z",
};

export async function mockPasswordAuth(page: Page, user = testIdentity) {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  const token = {
    user,
    access_token: "test-session",
    refresh_token: "test-refresh",
    expires_in: 3600,
    token_type: "bearer",
  };
  await page.route("**/auth/v1/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    const method = route.request().method();
    if (method === "OPTIONS" || pathname.endsWith("/logout")) return route.fulfill({ status: 204, headers });
    if (pathname.endsWith("/token")) return route.fulfill({ json: token, headers });
    if (pathname.endsWith("/user")) return route.fulfill({ json: user, headers });
    return route.fulfill({ status: 404, headers });
  });
}

export async function openEvaluation(page: Page, approved = true) {
  await mockPasswordAuth(page);
  await page.route("**/rest/v1/rpc/is_super_admin", (route) => route.fulfill({ json: false }));
  await page.route("**/rest/v1/evaluation_access?**", (route) => route.fulfill({
    json: [{ is_approved: true, approval_reviewed: approved }],
  }));

  await page.goto("/evaluation");
  await page.getByLabel("Email").fill(testIdentity.email);
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
}
