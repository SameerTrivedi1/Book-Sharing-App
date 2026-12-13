import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminClient, logIn, newUser, seedBook } from "./helpers";
import { RENTAL_PERIODS, rentalFee } from "../src/lib/pricing";

const unique = (word: string) => `${word} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function pageFor(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, email, next);
  return page;
}

async function askToRent(page: Page, bookId: string, days: number) {
  await page.goto(`/en/books/${bookId}`);
  await page.getByTestId("rent-prices").getByText(`${days} days`).click();
  await page.getByRole("button", { name: "Send rent request" }).click();
  await expect(page).toHaveURL(/\/en\/rentals\?requested=1$/);
}

test("a reader asks to rent a book and the owner accepts", async ({ page, browser }) => {
  const owner = await newUser("Rahul", { profile: true });
  const title = unique("Godaan");
  const bookId = await seedBook(owner.id, { title, author: "Premchand", category: "hindiLiterature", mrp: 400 });
  const renter = await newUser("Priya", { profile: true });

  await logIn(page, renter.email, `/en/books/${bookId}`);
  // 14 days is picked to start with; choosing 21 days updates the total.
  await expect(page.getByTestId("rent-total")).toHaveText("You'll pay ₹460: fee ₹60 + refundable deposit ₹400. Delivery is extra.");
  await page.getByTestId("rent-prices").getByText("21 days").click();
  await expect(page.getByTestId("rent-total")).toHaveText("You'll pay ₹480: fee ₹80 + refundable deposit ₹400. Delivery is extra.");
  await page.getByRole("button", { name: "Send rent request" }).click();

  await expect(page).toHaveURL(/\/en\/rentals\?requested=1$/);
  await expect(page.getByText("Request sent! The owner will accept or decline it soon.")).toBeVisible();
  const mine = page.getByTestId("rental").filter({ hasText: title });
  await expect(mine.getByText("21 days · fee ₹80 · deposit ₹400")).toBeVisible();
  await expect(mine.getByText("Waiting for owner")).toBeVisible();

  // The database worked out the same prices, and the owner's 70%.
  const { data: row } = await adminClient().from("rentals").select("fee, deposit, owner_share, status").eq("book_id", bookId).single();
  expect(row).toEqual({ fee: 80, deposit: 400, owner_share: 56, status: "requested" });

  // Asking twice isn't possible: the book page says it's waiting.
  await page.goto(`/en/books/${bookId}`);
  await expect(page.getByText("You asked for this book. Waiting for the owner to answer.")).toBeVisible();

  // The owner is pointed to the request from My books, and accepts it.
  const ownerPage = await pageFor(browser, owner.email, "/en/my-books");
  await ownerPage.getByTestId("requests-waiting").click();
  const request = ownerPage.getByTestId("rental").filter({ hasText: title });
  await expect(request.getByText("Priya, Kakadeo")).toBeVisible();
  await expect(request.getByText("You earn ₹56")).toBeVisible();
  await request.getByRole("button", { name: "Accept" }).click();
  await expect(ownerPage.getByText("Accepted. The book is now promised to this reader.")).toBeVisible();

  await page.goto("/en/rentals");
  await expect(page.getByTestId("rental").filter({ hasText: title }).getByText("Accepted, payment opens soon")).toBeVisible();

  // Everyone else now sees it as rented out.
  const other = await newUser("Other", { profile: true });
  const otherPage = await pageFor(browser, other.email, `/en/books/${bookId}`);
  await expect(otherPage.getByText("Rented out right now. Check back later.")).toBeVisible();
  await otherPage.goto(`/en/books?q=${encodeURIComponent(title)}`);
  await expect(otherPage.getByTestId("book-card").getByText("Rented out")).toBeVisible();
});

test("accepting one reader declines the others, and a decline can give a reason", async ({ browser }) => {
  const owner = await newUser("Owner", { profile: true });
  const first = unique("Ikigai");
  const second = unique("Sapiens");
  const bookA = await seedBook(owner.id, { title: first, author: "A", category: "selfHelp", mrp: 300 });
  const bookB = await seedBook(owner.id, { title: second, author: "B", category: "history", mrp: 300 });
  const amit = await newUser("Amit", { profile: true });
  const neha = await newUser("Neha", { profile: true });
  const amitPage = await pageFor(browser, amit.email, "/en/rentals");
  const nehaPage = await pageFor(browser, neha.email, "/en/rentals");
  await askToRent(amitPage, bookA, 7);
  await askToRent(nehaPage, bookA, 14);
  await askToRent(nehaPage, bookB, 7);

  const ownerPage = await pageFor(browser, owner.email, "/en/requests");
  await ownerPage.getByTestId("rental").filter({ hasText: first }).filter({ hasText: "Amit" }).getByRole("button", { name: "Accept" }).click();
  await expect(ownerPage.getByText("Accepted.")).toBeVisible();
  const nehaB = ownerPage.getByTestId("rental").filter({ hasText: second });
  // The reason box only appears after choosing Decline.
  await expect(nehaB.getByLabel("Reason for declining (optional)")).toBeHidden();
  await nehaB.getByText("Decline", { exact: true }).click();
  await nehaB.getByLabel("Reason for declining (optional)").fill("I'm reading it myself this month.");
  await nehaB.getByRole("button", { name: "Decline request" }).click();
  await expect(ownerPage.getByText("Declined. The reader will see it on their rentals page.")).toBeVisible();

  await nehaPage.reload();
  const nehaA = nehaPage.getByTestId("rental").filter({ hasText: first });
  await expect(nehaA.getByText("Declined")).toBeVisible();
  await expect(nehaA.getByText("The book went to another reader.")).toBeVisible();
  await expect(nehaPage.getByTestId("rental").filter({ hasText: second }).getByText("Reason: I'm reading it myself this month.")).toBeVisible();
});

test("a reader can cancel, and the book becomes available again", async ({ page, browser }) => {
  const owner = await newUser("Owner", { profile: true });
  const title = unique("Wings");
  const bookId = await seedBook(owner.id, { title, author: "Kalam", category: "biography", mrp: 350 });
  const renter = await newUser("Renter", { profile: true });
  await logIn(page, renter.email, `/en/books/${bookId}`);
  await askToRent(page, bookId, 7);
  const ownerPage = await pageFor(browser, owner.email, "/en/requests");
  await ownerPage.getByTestId("rental").filter({ hasText: title }).getByRole("button", { name: "Accept" }).click();
  await expect(ownerPage.getByText("Accepted.")).toBeVisible();

  await page.goto("/en/rentals");
  const row = page.getByTestId("rental").filter({ hasText: title });
  await row.getByText("Cancel request").click();
  await row.getByRole("button", { name: "Yes, cancel" }).click();
  await expect(page.getByText("Your request was cancelled.")).toBeVisible();
  await expect(page.getByTestId("rental").filter({ hasText: title }).getByText("Cancelled")).toBeVisible();
  const { data } = await adminClient().from("books").select("is_available").eq("id", bookId).single();
  expect(data?.is_available).toBe(true);
});

test("readers with 3 clean returns pay half the deposit", async ({ page }) => {
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title: unique("Half"), author: "A", category: "fiction", mrp: 499 });
  const renter = await newUser("Regular", { profile: true });
  await adminClient().from("profiles").update({ clean_returns: 3 }).eq("id", renter.id);
  await logIn(page, renter.email, `/en/books/${bookId}`);
  await expect(page.getByTestId("rent-total")).toHaveText("You'll pay ₹325: fee ₹75 + refundable deposit ₹250. Delivery is extra.");
  await expect(page.getByText("Half deposit, thanks to your on-time returns.")).toBeVisible();
  await page.getByRole("button", { name: "Send rent request" }).click();
  await expect(page).toHaveURL(/requested=1/);
  const { data } = await adminClient().from("rentals").select("deposit").eq("book_id", bookId).single();
  expect(data?.deposit).toBe(250);
});

test("readers without area and phone are asked to complete their profile; owners can't rent their own book", async ({ page, browser }) => {
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title: unique("Profile"), author: "A", category: "fiction", mrp: 200 });
  const newbie = await newUser("Newbie");
  await logIn(page, newbie.email, `/en/books/${bookId}`);
  await expect(page.getByText("Add your area and phone number to your profile to rent books.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send rent request" })).toHaveCount(0);

  const ownerPage = await pageFor(browser, owner.email, `/en/books/${bookId}`);
  await expect(ownerPage.getByText("This is your book.")).toBeVisible();
});

test("renting works in Hindi", async ({ page }) => {
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title: unique("गोदान"), author: "प्रेमचंद", category: "hindiLiterature", mrp: 250 });
  const renter = await newUser("Hindi", { profile: true });
  await logIn(page, renter.email, `/hi/books/${bookId}`);
  await page.getByRole("button", { name: "किराए की रिक्वेस्ट भेजें" }).click();
  await expect(page).toHaveURL(/\/hi\/rentals\?requested=1$/);
  await expect(page.getByText("रिक्वेस्ट भेज दी गई!")).toBeVisible();
  await expect(page.getByText("मालिक के जवाब का इंतज़ार")).toBeVisible();
});

test.describe("rentals are protected", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "only needs to run once");
  });

  test("the database charges exactly what the site shows", async () => {
    const admin = adminClient();
    for (const mrp of [50, 99, 250, 299, 333, 499, 1000, 1999, 20000]) {
      for (const days of RENTAL_PERIODS) {
        const { data } = await admin.rpc("rental_fee", { mrp, days });
        expect(data, `₹${mrp} for ${days} days`).toBe(rentalFee(mrp, days));
      }
    }
  });

  test("nobody can write rentals directly or set their own price", async () => {
    const owner = await newUser("owner", { profile: true });
    const bookId = await seedBook(owner.id, { title: unique("Direct"), author: "A", category: "fiction", mrp: 400 });
    const renter = await newUser("cheap", { profile: true });
    const insert = await renter.client.from("rentals").insert({
      book_id: bookId, renter_id: renter.id, owner_id: owner.id, days: 30, fee: 1, deposit: 0, owner_share: 0, renter_name: "x",
    });
    expect(insert.error).not.toBeNull();
    await renter.client.rpc("request_rental", { book_id: bookId, days: 30 });
    const update = await renter.client.from("rentals").update({ fee: 1, status: "accepted" }).eq("book_id", bookId);
    expect(update.error).not.toBeNull();
    const { data } = await adminClient().from("rentals").select("fee, status").eq("book_id", bookId).single();
    expect(data).toEqual({ fee: 100, status: "requested" });
  });

  test("only the owner can answer, and only the renter can cancel", async () => {
    const owner = await newUser("owner", { profile: true });
    const bookId = await seedBook(owner.id, { title: unique("Answer"), author: "A", category: "fiction", mrp: 400 });
    const renter = await newUser("renter", { profile: true });
    const stranger = await newUser("stranger", { profile: true });
    const { data: rentalId } = await renter.client.rpc("request_rental", { book_id: bookId, days: 7 });
    expect(typeof rentalId).toBe("string");

    expect((await stranger.client.rpc("respond_rental", { rental_id: rentalId, accept: true })).error).not.toBeNull();
    expect((await renter.client.rpc("respond_rental", { rental_id: rentalId, accept: true })).error).not.toBeNull();
    expect((await stranger.client.rpc("cancel_rental", { rental_id: rentalId })).error).not.toBeNull();
    expect((await owner.client.rpc("cancel_rental", { rental_id: rentalId })).error).not.toBeNull();
    // Strangers can't even see it.
    expect((await stranger.client.from("rentals").select("id").eq("id", rentalId)).data).toEqual([]);
    expect((await owner.client.from("rentals").select("id").eq("id", rentalId)).data).toHaveLength(1);
  });

  test("no renting your own book, a book waiting for approval, or the same book twice", async () => {
    const owner = await newUser("owner", { profile: true });
    const live = await seedBook(owner.id, { title: unique("Live"), author: "A", category: "fiction", mrp: 400 });
    const pending = await seedBook(owner.id, { title: unique("Pending"), author: "A", category: "fiction", mrp: 400, status: "pending" });
    const renter = await newUser("renter", { profile: true });
    expect((await owner.client.rpc("request_rental", { book_id: live, days: 7 })).error?.message).toContain("own_book");
    expect((await renter.client.rpc("request_rental", { book_id: pending, days: 7 })).error?.message).toContain("book_not_found");
    expect((await renter.client.rpc("request_rental", { book_id: live, days: 10 })).error?.message).toContain("bad_period");
    expect((await renter.client.rpc("request_rental", { book_id: live, days: 7 })).error).toBeNull();
    expect((await renter.client.rpc("request_rental", { book_id: live, days: 14 })).error?.message).toContain("already_requested");
  });
});
