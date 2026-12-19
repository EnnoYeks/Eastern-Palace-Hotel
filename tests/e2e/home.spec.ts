import { expect, test } from "@playwright/test";

test("public homepage clearly identifies the prototype state", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Eastern Palace Hotel/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeAttached();
  await expect(
    page.getByRole("navigation", { name: "Mobile navigation" }),
  ).toBeAttached();
  await expect(page.getByText("Development prototype")).toBeVisible();
  await expect(
    page.getByRole("status").getByText(/Not open for bookings/),
  ).toBeVisible();
});

test("mobile navigation opens and exposes the public sections", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  const menu = page.locator(".site-mobile-menu");
  await menu.locator("summary").click();
  await expect(menu).toHaveAttribute("open", "");

  const mobileNav = page.getByRole("navigation", { name: "Mobile navigation" });
  await expect(
    mobileNav.getByRole("link", { name: "Accommodation" }),
  ).toBeVisible();
  await expect(mobileNav.getByRole("link", { name: "Enquiries" })).toBeVisible();
});
