import { test } from "@playwright/test";

test.skip(true, "Playwright browsers are not installed for Milestone 1.");

test("register and reach the home shell", async ({ page }) => {
  await page.goto("/register");
});
