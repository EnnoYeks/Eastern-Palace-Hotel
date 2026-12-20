import { expect, test } from "@playwright/test";

test("public homepage clearly identifies the prototype state", async ({ page }) => {
  await page.goto("/");

  await expect(page).toHaveTitle(/Eastern Palace Hotel/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeAttached();
  await expect(
    page.locator('nav[aria-label="Mobile navigation"]'),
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
  await expect(mobileNav.getByRole("link", { name: "Contact" })).toBeVisible();
});


const publicRoutes = [
  { path: "/about", title: "About" },
  { path: "/accommodation", title: "Accommodation" },
  { path: "/facilities", title: "Facilities" },
  { path: "/restaurant", title: "Restaurant" },
  { path: "/events", title: "Events" },
  { path: "/gallery", title: "Gallery" },
  { path: "/contact", title: "Contact" },
  { path: "/privacy", title: "Privacy" },
  { path: "/status", title: "Guest request status" },
];

for (const route of publicRoutes) {
  test(`public route ${route.path} renders verified-content boundaries`, async ({ page }) => {
    await page.goto(route.path);

    await expect(page).toHaveTitle(new RegExp(route.title));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeAttached();
    await expect(page.getByText("Website in development")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  });
}

test("primary navigation connects the public pages", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");

  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navigation.getByRole("link", { name: "Accommodation" })).toHaveAttribute("href", "/accommodation");
  await expect(navigation.getByRole("link", { name: "Restaurant" })).toHaveAttribute("href", "/restaurant");
  await expect(page.getByRole("link", { name: "CONTACT", exact: true })).toHaveAttribute("href", "/contact");
});


test("public pages expose a keyboard skip link and keyboard-operable mobile menu", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/about");

  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);

  const menu = page.locator(".site-mobile-menu");
  await menu.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveAttribute("open", "");
  await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
});


test("accommodation request form stays safely unavailable until approved setup exists", async ({ page }) => {
  await page.goto("/accommodation");

  await expect(
    page.getByRole("heading", { name: "Tell us about your stay." }),
  ).toBeVisible();
  await expect(
    page.getByText("Guest privacy approval is pending"),
  ).toBeVisible();
  await expect(
    page.locator('script[src*="challenges.cloudflare.com"]'),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Send accommodation request/ }),
  ).toBeDisabled();
  await expect(
    page.getByText(/must approve its guest privacy notice before this form can collect personal information/),
  ).toBeVisible();
});

test("private guest status link exchanges its fragment token and removes it from the address bar", async ({ page }) => {
  await page.route("**/api/reservations/status", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        reference: "EPH-0123456789ABCDEFG",
        status: "pending",
        checkIn: "2027-02-10",
        checkOut: "2027-02-12",
      }),
    });
  });

  await page.goto("/status#token=abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG");
  await expect(page.getByRole("heading", { name: "Under review" })).toBeVisible();
  await expect(page.getByText("EPH-0123456789ABCDEFG")).toBeVisible();
  await expect(page).toHaveURL(/\/status$/);
});


test("private staff workspace presents an accessible sign-in screen", async ({ page }) => {
  await page.goto("/admin");

  await expect(page).toHaveTitle(/Staff workspace/);
  await expect(
    page.getByRole("heading", { name: "A calmer way to run the day." }),
  ).toBeVisible();
  await expect(page.getByLabel("Staff email")).toBeVisible();
  await expect(page.getByLabel("Password")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Continue securely/ }),
  ).toBeVisible();
  await expect(page.getByText("Access is limited to authorised hotel staff.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});


test("private integrations hub keeps provider status behind management authorization", async ({ page }) => {
  await page.goto("/admin/integrations");

  await expect(page).toHaveTitle(/Integrations/);
  await expect(page.getByRole("heading", { level: 1, name: "Integrations." })).toBeVisible();
  await expect(
    page.getByRole("alert").filter({
      hasText: /Staff access is not configured|Sign in to continue/,
    }),
  ).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});
