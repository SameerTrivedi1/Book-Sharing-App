import { expect, test } from "@playwright/test";
import { adminClient, logIn, newUser, testPhoto } from "./helpers";

const unique = (word: string) => `${word} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Puts a book straight into the practice database, as if an owner listed it and an admin approved it. */
async function seedBook(ownerId: string, book: { title: string; author: string; category: string; mrp: number; status?: string }) {
  const admin = adminClient();
  const path = `${ownerId}/${crypto.randomUUID()}.jpg`;
  const up = await admin.storage.from("book-photos").upload(path, testPhoto(300, 400), { contentType: "image/jpeg" });
  expect(up.error).toBeNull();
  const { data, error } = await admin
    .from("books")
    .insert({ owner_id: ownerId, condition: "good", photos: [path], status: "approved", ...book })
    .select("id")
    .single();
  expect(error).toBeNull();
  return data!.id as string;
}

test("search by title or author, then open the book and see its prices", async ({ page }) => {
  const owner = await newUser("owner", { profile: true }); // lives in Kakadeo
  const title = unique("Godaan");
  const author = unique("Premchand");
  await seedBook(owner.id, { title, author, category: "hindiLiterature", mrp: 400 });

  await page.goto("/en");
  await page.getByRole("searchbox", { name: "Search by title or author" }).filter({ visible: true }).fill(title);
  await page.getByRole("button", { name: "Search" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/en\/books\?q=/);
  await expect(page.getByText("1 book", { exact: true })).toBeVisible();
  const card = page.getByTestId("book-card").filter({ hasText: title });
  await expect(card).toContainText("Kakadeo");
  await expect(card).toContainText("from ₹40");

  // The author's name finds it too, even typed in lower case.
  await page.goto(`/en/books?q=${encodeURIComponent(author.toLowerCase())}`);
  await page.getByTestId("book-card").filter({ hasText: title }).click();

  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText(`by ${author}`)).toBeVisible();
  // 10/15/20/25% of ₹400 for 7/14/21/30 days.
  const prices = page.getByTestId("rent-prices");
  for (const [days, fee] of [[7, 40], [14, 60], [21, 80], [30, 100]]) {
    await expect(prices.getByText(`${days} days`)).toBeVisible();
    await expect(prices.getByText(`₹${fee}`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("Refundable deposit: ₹400")).toBeVisible();
  await expect(page.getByRole("button", { name: "Renting opens soon" })).toBeDisabled();
});

test("filter by category from the home page, then by area", async ({ page }) => {
  const kakadeo = await newUser("owner", { profile: true });
  const tag = unique("Sapiens");
  await seedBook(kakadeo.id, { title: `${tag} History`, author: "Yuval Harari", category: "history", mrp: 600 });
  const elsewhere = await newUser("owner2", { profile: true });
  await adminClient().from("profiles").update({ area: "civilLines" }).eq("id", elsewhere.id);
  await seedBook(elsewhere.id, { title: `${tag} Elsewhere`, author: "Yuval Harari", category: "history", mrp: 600 });

  await page.goto("/en");
  await page.getByRole("link", { name: "History" }).click();
  await expect(page).toHaveURL(/\/en\/books\?category=history$/);
  await expect(page.getByRole("combobox", { name: "Category" })).toHaveValue("history");

  await page.goto(`/en/books?category=history&q=${encodeURIComponent(tag)}`);
  await expect(page.getByTestId("book-card")).toHaveCount(2);
  // Choosing an area filters straight away.
  await page.getByRole("combobox", { name: "Area" }).selectOption("civilLines");
  await expect(page).toHaveURL(/area=civilLines/);
  await expect(page.getByTestId("book-card")).toHaveCount(1);
  await expect(page.getByTestId("book-card")).toContainText(`${tag} Elsewhere`);

  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/en\/books$/);
});

test("a book's area follows its owner when they move", async () => {
  const owner = await newUser("mover", { profile: true });
  const id = await seedBook(owner.id, { title: unique("Moving"), author: "A", category: "fiction", mrp: 100 });
  await owner.client.from("profiles").update({ area: "swaroopNagar" }).eq("id", owner.id);
  const { data } = await adminClient().from("books").select("area").eq("id", id).single();
  expect(data?.area).toBe("swaroopNagar");
});

test("books waiting for approval stay hidden, except from their owner", async ({ page, browser }) => {
  const owner = await newUser("owner", { profile: true });
  const title = unique("Pending");
  const id = await seedBook(owner.id, { title, author: "Someone", category: "fiction", mrp: 300, status: "pending" });

  await page.goto(`/en/books?q=${encodeURIComponent(title)}`);
  await expect(page.getByText("No books match yet.")).toBeVisible();
  await page.goto(`/en/books/${id}`);
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();

  const ownerPage = await (await browser.newContext()).newPage();
  await logIn(ownerPage, owner.email, "/en/my-books");
  await ownerPage.getByTestId("my-book").filter({ hasText: title }).getByRole("link").click();
  await expect(ownerPage.getByRole("heading", { name: title })).toBeVisible();
  await expect(ownerPage.getByText("Only you can see this page until the book is approved.")).toBeVisible();
  await expect(ownerPage.getByText("This is your book.")).toBeVisible();
});

test("browsing works in Hindi", async ({ page }) => {
  const owner = await newUser("owner", { profile: true });
  const title = unique("गोदान");
  await seedBook(owner.id, { title, author: "प्रेमचंद", category: "hindiLiterature", mrp: 250 });
  await page.goto(`/hi/books?q=${encodeURIComponent(title)}`);
  await expect(page.getByRole("heading", { name: "किताबें देखें" })).toBeVisible();
  await expect(page.getByText("1 किताब", { exact: true })).toBeVisible();
  await page.getByTestId("book-card").click();
  await expect(page.getByText("लेखक: प्रेमचंद")).toBeVisible();
  await expect(page.getByText("7 दिन")).toBeVisible();
});

test("odd search text doesn't break the page", async ({ page }) => {
  await page.goto(`/en/books?q=${encodeURIComponent("a,b)(*%_or.status.eq.pending")}&page=-4&category=nope`);
  await expect(page.getByRole("heading", { name: "Browse books" })).toBeVisible();
  await expect(page.getByText("No books match yet.")).toBeVisible();
});
