import { expect, test, type Page } from "@playwright/test";

async function clickFirstAvailabilitySlot(page: Page) {
  await page.locator("button[data-slot-start]").first().click();
}

test.describe("weekly template event", () => {
  test.skip(!process.env.DATABASE_URL, "Set DATABASE_URL to run this test.");

  test("creates weekly event and shows weekday best-time labels", async ({ page }) => {
    await page.goto("/new");
    const title = `E2E weekly ${Date.now()}`;
    await page.getByLabel("Title").fill(title);
    await page.getByRole("radio", { name: /days of the week/i }).click();
    await expect(page.getByText(/choose the calendar date later/i)).toBeVisible();
    await page.getByLabel(/meeting duration/i).selectOption("60");
    await page.getByRole("button", { name: /create event/i }).click();
    await expect(page).toHaveURL(/\/e\/[a-zA-Z0-9_-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/generally free each week/i)).toBeVisible();

    await page.locator("button[data-slot-start]").first().waitFor({ state: "visible" });

    await page.getByLabel(/your name/i).fill("Guest A");
    await clickFirstAvailabilitySlot(page);
    await page.getByRole("button", { name: /save availability/i }).click();
    await expect(page.getByRole("heading", { name: /Who responded \(1\)/ })).toBeVisible({
      timeout: 15_000,
    });

    await page.reload();
    await page.locator("button[data-slot-start]").first().waitFor({ state: "visible" });

    await page.getByLabel(/your name/i).fill("Guest B");
    await clickFirstAvailabilitySlot(page);
    await page.getByRole("button", { name: /save availability/i }).click();
    await expect(page.getByRole("heading", { name: /Who responded \(2\)/ })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /find best time/i }).click();
    await expect(page.getByRole("heading", { name: /^Best times$/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Any week — pick a calendar date/i)).toBeVisible();
    await expect(page.getByText(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\b/i)).not.toBeVisible();
  });
});
