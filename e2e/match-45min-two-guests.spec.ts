import { DateTime } from "luxon";
import { expect, test, type Page } from "@playwright/test";

/**
 * Pick two grid cells whose UTC starts differ by exactly 30 minutes so merged
 * availability is 60 minutes — enough for a 45-minute meeting.
 */
async function clickTwoConsecutive30mSlots(page: Page) {
  const buttons = page.locator("button[data-slot-start]");
  const count = await buttons.count();
  const starts: string[] = [];
  for (let i = 0; i < count; i++) {
    const v = await buttons.nth(i).getAttribute("data-slot-start");
    if (v) starts.push(v);
  }
  const ordered = [...new Set(starts)].sort();
  let a: string | null = null;
  let b: string | null = null;
  for (let i = 0; i < ordered.length - 1; i++) {
    const t0 = DateTime.fromISO(ordered[i], { zone: "utc" });
    const t1 = DateTime.fromISO(ordered[i + 1], { zone: "utc" });
    if (t1.diff(t0, "minutes").minutes === 30) {
      a = ordered[i];
      b = ordered[i + 1];
      break;
    }
  }
  if (!a || !b) {
    throw new Error("No consecutive 30-minute UTC slots found in grid");
  }
  await page.locator(`button[data-slot-start="${a}"]`).click();
  await page.locator(`button[data-slot-start="${b}"]`).click();
}

test.describe("45-minute event: two guests overlap", () => {
  test.skip(!process.env.DATABASE_URL, "Set DATABASE_URL to run this test.");

  test("Find best time shows options when both guests share a 60m block", async ({ page }) => {
    await page.goto("/new");
    const title = `E2E match45 ${Date.now()}`;
    await page.getByLabel("Title").fill(title);
    await page.getByLabel(/meeting duration/i).fill("45");
    await page.getByRole("button", { name: /create event/i }).click();
    await expect(page).toHaveURL(/\/e\/[a-zA-Z0-9_-]+$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({ timeout: 15_000 });

    await page.locator("button[data-slot-start]").first().waitFor({ state: "visible" });

    await page.getByLabel(/your name/i).fill("Guest A");
    await clickTwoConsecutive30mSlots(page);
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
    await clickTwoConsecutive30mSlots(page);
    await page.getByRole("button", { name: /save availability/i }).click();
    await expect(page.getByRole("heading", { name: /Who responded \(2\)/ })).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole("button", { name: /find best time/i }).click();
    await expect(
      page.getByRole("heading", { name: /times that work for everyone/i }),
    ).toBeVisible({ timeout: 15_000 });
  });
});
