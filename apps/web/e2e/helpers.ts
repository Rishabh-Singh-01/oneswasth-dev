import { type Browser, expect, type Page } from "@playwright/test";
import type { Login } from "./data";

export async function signIn(page: Page, { mobile, password }: Login) {
  await page.goto("/login");
  await page.getByLabel("Mobile number").fill(mobile.replace("+91", ""));
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** A second person on their own computer. */
export async function newPerson(browser: Browser, login: Login): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, login);
  return page;
}
