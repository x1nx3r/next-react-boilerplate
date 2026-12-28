import { expect, test } from "@playwright/test";

import { loginAs } from "./helpers";

test("guests visiting root are sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Masuk", exact: true }),
  ).toBeVisible();
});

test("signed-in users visiting root land on the dashboard", async ({
  page,
}) => {
  await loginAs(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
});
