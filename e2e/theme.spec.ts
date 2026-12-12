import { expect, test } from "@playwright/test";

const isDark = (page: import("@playwright/test").Page) =>
  page.evaluate(() => document.documentElement.classList.contains("dark"));

test("follows the phone's own setting on a first visit", async ({ browser }) => {
  const dark = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  await dark.goto("/en");
  expect(await isDark(dark)).toBe(true);
  await expect(dark.getByRole("button", { name: "Dark theme" })).toHaveAttribute("aria-pressed", "true");

  const light = await (await browser.newContext({ colorScheme: "light" })).newPage();
  await light.goto("/en");
  expect(await isDark(light)).toBe(false);
  await expect(light.getByRole("button", { name: "Light theme" })).toHaveAttribute("aria-pressed", "true");
});

test("moon switches to dark, sun back to light, and the choice is remembered", async ({ browser }) => {
  const page = await (await browser.newContext({ colorScheme: "light" })).newPage();
  await page.goto("/en");

  await page.getByRole("button", { name: "Dark theme" }).click();
  expect(await isDark(page)).toBe(true);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe("rgb(20, 23, 28)");

  // Still dark after reloading and after switching language.
  await page.reload();
  expect(await isDark(page)).toBe(true);
  await page.getByRole("link", { name: "हिंदी" }).click();
  await expect(page).toHaveURL(/\/hi$/);
  await expect.poll(() => isDark(page)).toBe(true);
  await expect(page.getByRole("button", { name: "गहरी थीम" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "हल्की थीम" }).click();
  expect(await isDark(page)).toBe(false);
  await page.reload();
  expect(await isDark(page)).toBe(false);
});

test("no errors in the browser console", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/en");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await page.reload();
  expect(errors).toEqual([]);
});
