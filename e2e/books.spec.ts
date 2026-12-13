import { expect, test, type Page } from "@playwright/test";
import { adminClient, field, logIn, newUser, submit, testPhoto } from "./helpers";

const uniqueTitle = (tag: string) => `${tag} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

async function addPhotos(page: Page, count: number) {
  const files = Array.from({ length: count }, (_, i) => ({
    name: `photo-${i}.png`,
    mimeType: "image/png",
    buffer: testPhoto(1200, 1600, [40 * i, 120, 200 - 40 * i]),
  }));
  await page.getByTestId("photo-input").filter({ visible: true }).setInputFiles(files);
  await expect(page.getByRole("button", { name: "Remove photo" })).toHaveCount(count);
}

async function fillBook(page: Page, title: string) {
  await field(page, "Book title").fill(title);
  await field(page, "Author").fill("James Clear");
  await field(page, "Category").selectOption("selfHelp");
  await field(page, "MRP (printed price)").fill("499");
  await page.getByText("Good", { exact: true }).filter({ visible: true }).click();
}

test("an owner lists a book with photos, and an admin approves it", async ({ page, browser }) => {
  const owner = await newUser("owner", { profile: true });
  await logIn(page, owner.email, "/en/books/new");

  // Sending an empty form explains each missing piece.
  await submit(page).click();
  await expect(page.getByText("Enter the book's title.")).toBeVisible();
  await expect(page.getByText("Add at least one photo of the book.")).toBeVisible();

  const title = uniqueTitle("Atomic Habits");
  await fillBook(page, title);
  // ₹499 for 14 days is ₹75 (15%), and the owner keeps 70% of that.
  await expect(page.getByText("If someone rents it for 14 days, you earn ₹53.")).toBeVisible();
  await addPhotos(page, 2);
  await expect(page.getByText("Cover", { exact: true })).toBeVisible();
  await submit(page).click();

  await expect(page).toHaveURL(/\/en\/my-books\?added=1$/);
  await expect(page.getByText("Thanks! Your book has been sent for approval.")).toBeVisible();
  const myBook = page.getByTestId("my-book").filter({ hasText: title });
  await expect(myBook.getByText("Waiting for approval")).toBeVisible();
  await expect(myBook.getByText("Self-help · MRP ₹499 · Good")).toBeVisible();

  // The photos were shrunk before upload: 1200x1600 stays within 1600px, saved as JPEG.
  const { data: row } = await adminClient().from("books").select("photos, status").eq("owner_id", owner.id).single();
  expect(row?.status).toBe("pending");
  expect(row?.photos).toHaveLength(2);
  expect(row?.photos[0]).toMatch(new RegExp(`^${owner.id}/[0-9a-f-]{36}\\.jpg$`));

  // Not live yet: a visitor can't see it.
  const visitor = (await newUser("visitor")).client;
  expect((await visitor.from("books").select("id").eq("owner_id", owner.id)).data).toEqual([]);

  // The admin sees it with the owner's details and approves it.
  const admin = await newUser("admin", { admin: true });
  const adminPage = await (await browser.newContext()).newPage();
  await logIn(adminPage, admin.email, "/en/admin/books");
  const pending = adminPage.getByTestId("pending-book").filter({ hasText: title });
  await expect(pending.getByText("Listed by owner, Kakadeo · 9876543210")).toBeVisible();
  await pending.getByRole("button", { name: "Approve" }).click();
  await expect(adminPage.getByText("Book approved. It is now live.")).toBeVisible();
  await expect(adminPage.getByTestId("pending-book").filter({ hasText: title })).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId("my-book").filter({ hasText: title }).getByText("Live")).toBeVisible();
  expect((await visitor.from("books").select("title").eq("owner_id", owner.id)).data).toEqual([{ title }]);
});

test("a rejected book shows the owner the admin's reason", async ({ page, browser }) => {
  const owner = await newUser("owner", { profile: true });
  const title = uniqueTitle("Blurry Book");
  await logIn(page, owner.email, "/en/books/new");
  await fillBook(page, title);
  await addPhotos(page, 1);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/my-books\?added=1$/);

  const admin = await newUser("admin", { admin: true });
  const adminPage = await (await browser.newContext()).newPage();
  await logIn(adminPage, admin.email, "/en/admin/books");
  const pending = adminPage.getByTestId("pending-book").filter({ hasText: title });
  await expect(pending.getByLabel("Reason for rejecting")).toBeHidden();
  await pending.getByText("Reject", { exact: true }).click();
  await pending.getByLabel("Reason for rejecting").fill("Photos are blurry, please retake them.");
  await pending.getByRole("button", { name: "Reject book" }).click();
  await expect(adminPage.getByText("Book rejected. The owner will see your reason.")).toBeVisible();

  await page.reload();
  const myBook = page.getByTestId("my-book").filter({ hasText: title });
  await expect(myBook.getByText("Not approved")).toBeVisible();
  await expect(myBook.getByText("Reason: Photos are blurry, please retake them.")).toBeVisible();
});

test("an owner can remove their listing", async ({ page }) => {
  const owner = await newUser("owner", { profile: true });
  const title = uniqueTitle("Old Notes");
  await logIn(page, owner.email, "/en/books/new");
  await fillBook(page, title);
  await addPhotos(page, 1);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/my-books\?added=1$/);

  const { data: before } = await adminClient().from("books").select("photos").eq("owner_id", owner.id).single();
  const myBook = page.getByTestId("my-book").filter({ hasText: title });
  await myBook.getByText("Remove listing").click();
  await myBook.getByRole("button", { name: "Yes, remove" }).click();
  await expect(page.getByText("Your listing was removed.")).toBeVisible();
  await expect(page.getByText("You haven't listed a book yet.")).toBeVisible();
  // The photo is gone from storage too.
  const { data: files } = await adminClient().storage.from("book-photos").list(owner.id);
  expect(files?.map((f) => `${owner.id}/${f.name}`)).not.toContain(before!.photos[0]);
});

test("owners must add their area and phone before listing", async ({ page }) => {
  const owner = await newUser("newbie");
  await logIn(page, owner.email, "/en/books/new");
  await expect(page.getByText("Before you list a book, add your area and phone number")).toBeVisible();
  await page.getByRole("link", { name: "Complete my profile" }).click();
  await expect(page).toHaveURL(/\/en\/profile$/);
  await field(page, "Area in Kanpur").selectOption("kakadeo");
  await field(page, "Mobile number").fill("9876543210");
  await page.getByRole("button", { name: "Save changes" }).filter({ visible: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  // Going back shows the form now, not the old message.
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/books\/new$/);
  await expect(field(page, "Book title")).toBeVisible();
  await expect(page.getByText("Before you list a book")).toHaveCount(0);
});

test("the list-a-book form works in Hindi", async ({ page }) => {
  const owner = await newUser("hindi", { profile: true });
  await logIn(page, owner.email, "/hi/books/new");
  await expect(page.getByRole("heading", { name: "किताब जोड़ें" })).toBeVisible();
  await submit(page).click();
  await expect(page.getByText("किताब का नाम लिखें।")).toBeVisible();
  await expect(page.getByText("किताब की कम से कम एक फ़ोटो जोड़ें।")).toBeVisible();
});

test("only admins can open the approval page", async ({ page }) => {
  const person = await newUser("regular", { profile: true });
  await logIn(page, person.email);
  await page.goto("/en/admin/books");
  await expect(page.getByRole("heading", { name: "404" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("people who aren't logged in are asked to log in first", async ({ page }) => {
  await page.goto("/en/books/new");
  await expect(page).toHaveURL(/\/en\/login\?next=/);
});

test("an admin who lists a book is pointed straight to the approval page", async ({ page }) => {
  const admin = await newUser("admin-owner", { admin: true });
  const title = uniqueTitle("Admin Book");
  await logIn(page, admin.email, "/en/books/new");
  await fillBook(page, title);
  await addPhotos(page, 1);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/my-books\?added=1$/);
  await page.getByTestId("admin-waiting").click();
  await expect(page).toHaveURL(/\/en\/admin\/books$/);
  await expect(page.getByTestId("pending-book").filter({ hasText: title })).toBeVisible();
});

test("people who aren't admins don't see the approval link", async ({ page }) => {
  const owner = await newUser("plain-owner", { profile: true });
  const title = uniqueTitle("Plain Book");
  await logIn(page, owner.email, "/en/books/new");
  await fillBook(page, title);
  await addPhotos(page, 1);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/my-books\?added=1$/);
  await expect(page.getByTestId("admin-waiting")).toHaveCount(0);
});
