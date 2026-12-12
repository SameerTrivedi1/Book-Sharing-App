import { expect, test } from "@playwright/test";

test("opening the site sends an English browser to /en", async ({ browser }) => {
  const page = await (await browser.newContext({ locale: "en-IN" })).newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Rent books from readers in Kanpur",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("a Hindi browser lands on the Hindi site", async ({ browser }) => {
  const page = await (await browser.newContext({ locale: "hi-IN" })).newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/hi$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "कानपुर के पाठकों से किताबें किराये पर लें",
  );
});

test("switching language changes the page and is remembered", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "हिंदी" }).click();
  await expect(page).toHaveURL(/\/hi$/);
  await expect(page.getByRole("heading", { name: "श्रेणी के अनुसार देखें" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");

  // Coming back to the bare address keeps Hindi.
  await page.goto("/");
  await expect(page).toHaveURL(/\/hi$/);

  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
});

test("shows all 12 categories", async ({ page }) => {
  await page.goto("/en");
  const categories = page.getByRole("heading", { name: "Browse by category" }).locator("+ ul > li");
  await expect(categories).toHaveCount(12);
  await expect(categories.first()).toContainText("Fiction");
});

test("prices match the pricing model for a ₹400 book", async ({ page }) => {
  await page.goto("/en");
  await expect(page.getByTestId("price-7")).toContainText("₹40 for 7 days");
  await expect(page.getByTestId("price-14")).toContainText("₹60 for 14 days");
  await expect(page.getByTestId("price-21")).toContainText("₹80 for 21 days");
  await expect(page.getByTestId("price-30")).toContainText("₹100 for 30 days");
});

test("an unknown language shows the not-found page", async ({ page }) => {
  const response = await page.goto("/fr");
  expect(response?.status()).toBe(404);
});
