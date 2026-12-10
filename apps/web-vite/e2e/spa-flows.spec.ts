import { expect, test, type Page } from "@playwright/test";

// End-to-end flows that need the FastAPI backend with HMORE_DEMO_AUTH=true (local development only).
// Note: these create real records (a repair and a pending registration) on every run, so point them at a
// disposable dev database, not the one you are about to record a demo from.
const API = process.env.PLAYWRIGHT_API_URL ?? "http://127.0.0.1:8000";

async function signInAs(page: Page, role: string) {
  await page.goto("/demo-login");
  await page.getByRole("button", { name: new RegExp(`^${role}$`, "i") }).click();
  await page.waitForURL((url) => url.pathname.startsWith("/dashboard") || url.pathname === "/account");
}

test.describe("browser app flows", () => {
  test.beforeAll(async ({ request }) => {
    const up = await request.get(`${API}/health`, { timeout: 3000 }).then((r) => r.ok()).catch(() => false);
    test.skip(!up, `needs the API running at ${API} (demo auth enabled)`);
  });

  test("demo sign-in lands each role on its own home", async ({ page }) => {
    await signInAs(page, "Landlord");
    await expect(page).toHaveURL(/\/dashboard\/landlord$/);
    await expect(page.getByRole("heading", { name: /portfolio overview/i })).toBeVisible();
  });

  test("signed-out visit to the dashboard is sent to sign in and back", async ({ page, context }) => {
    await context.clearCookies();
    await page.goto("/dashboard/maintenance");
    await expect(page).toHaveURL(/\/demo-login\?returnTo=%2Fdashboard%2Fmaintenance|\/login\?returnTo=/);
  });

  test("wrong password shows a friendly error", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("nobody@example.com");
    await page.locator('input[type="password"]').fill("not-the-password");
    await page.getByRole("button", { name: /sign in/i }).click();
    await expect(page).toHaveURL(/\/login\?error=/);
    await expect(page.getByRole("alert")).toBeVisible();
  });

  test("organisation admin can report a repair and see it", async ({ page, request }) => {
    await signInAs(page, "Organisation Admin");
    const login = await request.post(`${API}/api/v1/auth/demo/login`, { data: { role: "organisation_admin" } });
    const token = (await login.json()).access_token as string;
    const properties = await request.get(`${API}/api/v1/properties?page_size=1`, { headers: { Authorization: `Bearer ${token}` } });
    const propertyId = (await properties.json()).items?.[0]?.id as string | undefined;
    test.skip(!propertyId, "needs seeded demo data (scripts/seed_demo_data.py)");

    const title = `E2E leaking tap ${Date.now()}`;
    await page.goto("/dashboard/maintenance/new");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Description").fill("Dripping constantly since this morning.");
    await page.getByLabel("Property reference").fill(propertyId!);
    await page.getByRole("button", { name: /send|submit|report/i }).first().click();
    await page.waitForURL(/\/dashboard\/maintenance\/[0-9a-f-]{36}$/);
    await expect(page.getByText(title).first()).toBeVisible();

    await page.goto("/dashboard/maintenance?view=list");
    await expect(page.getByText(title).first()).toBeVisible();
  });

  test("forgot password confirms without revealing whether the email exists", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.locator('input[name="email"]').fill("nobody@example.com");
    await page.getByRole("button").filter({ hasText: /send|reset|link/i }).first().click();
    await expect(page).toHaveURL(/\/forgot-password\?sent=1/);
  });

  test("registration request goes to the pending page", async ({ page }) => {
    const stamp = Date.now();
    await page.goto("/register");
    await page.locator('input[name="full_name"]').fill("E2E Tester");
    await page.locator('input[name="email"]').fill(`e2e.${stamp}@example.com`);
    await page.locator('input[name="password"]').fill("Str0ng!Passw0rd#2026");
    await page.locator('input[name="confirm_password"]').fill("Str0ng!Passw0rd#2026");
    await page.locator('select[name="requested_role"]').selectOption("tenant");
    await page.locator('input[name="organisation_slug"]').fill("demo-housing");
    await page.locator('input[name="terms_accepted"]').check();
    await page.locator('input[name="privacy_accepted"]').check();
    await page.getByRole("button", { name: /request|register|create|submit/i }).first().click();
    await expect(page).toHaveURL(/\/register\/pending|\/register\?error=/);
    await expect(page).toHaveURL(/\/register\/pending/);
  });

  test("sign out clears the session", async ({ page }) => {
    await signInAs(page, "Tenant");
    await page.goto("/auth/logout");
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/demo-login|\/login/);
  });
});
