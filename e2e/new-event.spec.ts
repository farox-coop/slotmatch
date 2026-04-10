import { expect, test } from "@playwright/test";

test.describe("new event form", () => {
  test("renders required fields", async ({ page }) => {
    await page.goto("/new");
    await expect(page.getByLabel("Title")).toBeVisible();
    await expect(page.getByLabel(/description/i)).toBeVisible();
    await expect(page.getByLabel(/meeting duration/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /create event/i })).toBeVisible();
  });
});

test.describe("create event (database)", () => {
  test.skip(!process.env.DATABASE_URL, "Set DATABASE_URL to run this test.");

  test("creates an event and opens guest page", async ({ page }) => {
    await page.goto("/new");
    const title = `E2E ${Date.now()}`;
    await page.getByLabel("Title").fill(title);
    await page.getByRole("button", { name: /create event/i }).click();
    await expect(page).toHaveURL(/\/e\/[a-zA-Z0-9_-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 15_000 });
  });
});
