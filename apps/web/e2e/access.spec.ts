import { expect, test } from "@playwright/test";
import { e2eData } from "./data";
import { signIn } from "./helpers";

test("a new account must choose a password first, then gets in with it", async ({ page }) => {
  const { newcomer } = e2eData();
  const next = "Chosen5678pw";
  await signIn(page, newcomer);
  await expect(page).toHaveURL(/\/change-password/);
  await page.goto("/my-queue");
  await expect(page).toHaveURL(/\/change-password/);

  await page.getByLabel(/^Temporary password/).fill(newcomer.password);
  await page.getByLabel(/^New password/).fill(next);
  await page.getByLabel(/^Confirm new password/).fill(next);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, { ...newcomer, password: next });
  await expect(page).toHaveURL(/\/dashboard/);
});

test("an inactive clinic is told so and reaches no queue", async ({ page }) => {
  await signIn(page, e2eData().inactive);
  await expect(page).toHaveURL(/\/inactive/);
  await page.goto("/queue");
  await expect(page).toHaveURL(/\/inactive/);
});
