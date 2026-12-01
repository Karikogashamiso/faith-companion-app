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

test("manifest is valid JSON with icons", async ({ request }) => {
  const res = await request.get("/manifest.json");
  expect(res.ok()).toBeTruthy();
  const json = await res.json();
  expect(json.name).toContain("Candlelit Word");
  expect(Array.isArray(json.icons)).toBeTruthy();
});
