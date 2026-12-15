import { test, expect } from "@playwright/test";

// Smoke coverage for the launch-critical public surfaces. Auth/AI/payment flows
// that need real backend state are intentionally out of scope here.

test("the app entry sends a signed-out visitor to sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/auth$/);
  await expect(page.getByPlaceholder(/you@example\.com/i)).toBeVisible();
});

test("auth page loads with an email field", async ({ page }) => {
  await page.goto("/auth");
  await expect(page.getByPlaceholder(/you@example\.com/i)).toBeVisible();
});

test("an email link opened over a failed one takes its place", async ({ page }) => {
  await page.goto("/auth/confirm?error_code=otp_expired");
  await expect(page.getByText("This link didn't work")).toBeVisible();
  // What the app shell does with a link while this screen is open.
  await page.evaluate(() =>
    window.history.replaceState({}, "", "/auth/confirm?token_hash=x&type=recovery"),
  );
  await expect(page.getByText("Reset your password")).toBeVisible();
  await expect(page).toHaveURL(/\/auth\/confirm$/);
});

test("manifest is valid JSON with icons", async ({ request }) => {
  const res = await request.get("/manifest.json");
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.name).toContain("Candlelit Word");
  expect(Array.isArray(json.icons)).toBeTruthy();
});
