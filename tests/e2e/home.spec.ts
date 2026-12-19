import { expect, test } from "@playwright/test";

test("public homepage clearly identifies the prototype state", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Eastern Palace Hotel/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("PROTOTYPE · NOT OPEN FOR BOOKINGS")).toBeVisible();
  await expect(page.getByText(/No booking is being accepted through this prototype/)).toBeVisible();
});
