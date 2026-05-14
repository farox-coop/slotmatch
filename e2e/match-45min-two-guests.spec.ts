import { expect, test, type Page } from "@playwright/test";

/** One click selects a full meeting-length block (60 min → two 30-minute grid cells). */
async function clickFirstAvailabilitySlot(page: Page) {
  await page.locator("button[data-slot-start]").first().click();
}

test.describe("1-hour event: two guests overlap", () => {
  test.skip(!process.env.DATABASE_URL, "Set DATABASE_URL to run this test.");

  test("Find best time shows options when both guests share a 60m block", async ({ page }) => {
    await page.goto("/new");
    const title = `E2E match45 ${Date.now()}`;
    await page.getByLabel("Title").fill(title);
    await page.getByLabel(/meeting duration/i).selectOption("60");
    await page.getByRole("button", { name: /create event/i }).click();
    await expect(page).toHaveURL(/\/e\/[a-zA-Z0-9_-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 15_000 });

    await page.locator("button[data-slot-start]").first().waitFor({ state: "visible" });

    await page.getByLabel(/your name/i).fill("Guest A");
    await clickFirstAvailabilitySlot(page);
    await page.getByRole("button", { name: /save availability/i }).click();
    await expect(page.getByRole("heading", { name: /Who responded \(1\)/ })).toBeVisible({
      timeout: 15_000,
    });

    // Fresh mount so the grid selection state is not left over from Guest A (the client only
    // hydrates `selected` when the typed name matches an existing response).
    await page.reload();
    await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 15_000 });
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
  });
});
