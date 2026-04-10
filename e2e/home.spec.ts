import { expect, test } from "@playwright/test";

test.describe("home", () => {
  test("shows SlotMatch and navigates to new event", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "SlotMatch" })).toBeVisible();
    await page.getByRole("link", { name: /create an event/i }).click();
    await expect(page).toHaveURL(/\/new$/);
    await expect(page.getByRole("heading", { name: "New event" })).toBeVisible();
  });
});
