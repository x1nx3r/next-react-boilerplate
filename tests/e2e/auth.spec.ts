import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("guests are redirected to the login page", async ({ page }) => {
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin%2Fusers/);
  await expect(
    page.getByRole("heading", { name: "Masuk", exact: true }),
  ).toBeVisible();
});

test("platform admin signs in and sees the dashboard", async ({ page }) => {
  await loginAs(page);
  await expect(
    page.getByRole("heading", { name: "Dasbor", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Total pengguna")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Peran", exact: true }),
  ).toBeVisible();
});

test("HRD signs in to the dashboard", async ({ page }) => {
  await loginAs(page, "hrd@example.com");
  await expect(
    page.getByRole("heading", { name: "Dasbor", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Peran", exact: true }),
  ).toHaveCount(0);
});

test("regular users see a personal dashboard", async ({ page }) => {
  await loginAs(page, "employee@example.com");
  await expect(
    page.getByRole("heading", { name: "Dasbor", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Total pengguna")).toHaveCount(0);
  await expect(page.getByText("Software Engineer").first()).toBeVisible();
});
