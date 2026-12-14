import { expect, test, type Browser, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, field, logIn, newUser, seedBook, testPhoto } from "./helpers";

const unique = (word: string) => `${word} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const newReference = () => String(Math.floor(1e11 + Math.random() * 9e11));

async function pageFor(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, email, next);
  return page;
}

/** A ₹400 book rented for 14 days and paid for: fee ₹60 (owner ₹42) + deposit ₹400. */
async function paidRental(title = unique("Godaan")) {
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title, author: "Premchand", category: "hindiLiterature", mrp: 400 });
  const renter = await newUser("Priya", { profile: true });
  const admin = await newUser("Sam", { admin: true });
  const { data: rentalId, error } = await renter.client.rpc("request_rental", { book_id: bookId, days: 14 });
  expect(error).toBeNull();
  expect((await owner.client.rpc("respond_rental", { rental_id: rentalId, accept: true })).error).toBeNull();
  const { data: paymentId } = await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() });
  expect((await admin.client.rpc("check_payment", { payment_id: paymentId, received: true })).error).toBeNull();
  return { owner, renter, admin, bookId, rentalId: rentalId as string, title };
}

/** Uploads a condition photo as this person, returning its path (or the error). */
async function uploadPhoto(client: SupabaseClient, rentalId: string) {
  const path = `${rentalId}/${crypto.randomUUID()}.jpg`;
  const { error } = await client.storage.from("condition-photos").upload(path, testPhoto(60, 80), { contentType: "image/jpeg" });
  return { path, error };
}

async function addPhoto(page: Page) {
  await page.getByTestId("condition-photo-input").filter({ visible: true })
    .setInputFiles({ name: "book.png", mimeType: "image/png", buffer: testPhoto(600, 800) });
}

test("a full rental from hand-over to a settled, closed return", async ({ page, browser }) => {
  const { owner, renter, admin, rentalId, title } = await paidRental();
  await adminClient().from("profiles").update({ upi_id: "priya@okaxis" }).eq("id", renter.id);

  // The owner is told to hand the book over, and does it with a photo.
  await logIn(page, owner.email, "/en/my-books");
  await page.getByTestId("handover-waiting").click();
  await page.getByTestId("rental").filter({ hasText: title }).getByRole("link", { name: "Hand over the book" }).click();
  await expect(page).toHaveURL(new RegExp(`/en/rentals/${rentalId}$`));
  await page.getByRole("button", { name: "Save photos and mark handed over" }).click();
  await expect(page.getByText("Add at least one photo of the book.")).toBeVisible();
  await addPhoto(page);
  await page.getByRole("button", { name: "Save photos and mark handed over" }).click();
  await expect(page.getByText("Saved. The rental period has started.")).toBeVisible();
  await expect(page.getByTestId("photos-handover").locator("img")).toHaveCount(1);

  // The reader sees the due date and the photo.
  const renterPage = await pageFor(browser, renter.email, "/en/rentals");
  const row = renterPage.getByTestId("rental").filter({ hasText: title });
  await expect(row.getByText("With the reader")).toBeVisible();
  await row.getByRole("link", { name: "See rental details" }).click();
  await expect(renterPage.getByTestId("due")).toContainText("Due back on");
  await expect(renterPage.getByText("Enjoy the book!")).toBeVisible();
  await expect(renterPage.getByTestId("photos-handover").locator("img")).toHaveCount(1);

  // The book comes back with pen marks.
  await page.goto("/en/requests");
  await page.getByTestId("rental").filter({ hasText: title }).getByRole("link", { name: "Book came back" }).click();
  await addPhoto(page);
  await page.getByText("Damaged", { exact: true }).click();
  await field(page, "What's wrong with it? (optional)").fill("Pen marks on page 12.");
  await page.getByRole("button", { name: "Save photos and mark returned" }).click();
  await expect(page.getByText("Saved. Our team will check the return")).toBeVisible();

  // The admin checks it: minor damage is suggested, with what each choice means in rupees.
  const adminPage = await pageFor(browser, admin.email, "/en/my-books");
  await adminPage.getByTestId("returns-waiting").click();
  await expect(adminPage).toHaveURL(/\/en\/admin\/rentals$/);
  await adminPage.getByTestId("rental").filter({ hasText: title }).getByRole("link", { name: "Check return" }).click();
  const settle = adminPage.getByTestId("settle");
  await expect(settle).toContainText("The owner says it came back damaged. “Pen marks on page 12.”");
  await expect(settle.getByRole("radio", { name: /Minor damage/ })).toBeChecked();
  await expect(settle).toContainText("Reader gets back ₹340 · owner gets ₹102");
  await expect(adminPage.getByTestId("photos-return").locator("img")).toHaveCount(1);
  await settle.getByRole("button", { name: "Confirm and work out payments" }).click();
  await expect(adminPage.getByText("Settled. Now send the money")).toBeVisible();

  // Then sends both amounts and records the references.
  const payouts = adminPage.getByTestId("payouts");
  await expect(payouts).toContainText("Refund ₹340 to the reader, Priya");
  await expect(payouts).toContainText("priya@okaxis");
  await expect(payouts).toContainText("Pay ₹102 to the owner, Owner");
  await expect(payouts).toContainText("No UPI ID in their profile yet.");
  await field(adminPage, "12-digit UPI reference of the money you sent").first().fill(newReference());
  await adminPage.getByRole("button", { name: "Record as sent" }).first().click();
  await expect(adminPage.getByText("Recorded.")).toBeVisible();
  await field(adminPage, "12-digit UPI reference of the money you sent").fill(newReference());
  await adminPage.getByRole("button", { name: "Record as sent" }).click();
  await expect(adminPage.getByText("All done")).toBeVisible();

  // Everyone sees the outcome; the book can be rented again; a damaged return doesn't count as clean.
  await renterPage.reload();
  const settlement = renterPage.getByTestId("settlement");
  await expect(settlement).toContainText("Damage charge− ₹60");
  await expect(settlement).toContainText("Refund to reader₹340");
  await expect(settlement).not.toContainText("Payout to owner");
  await page.goto(`/en/rentals/${rentalId}`);
  await expect(page.getByTestId("settlement")).toContainText("Payout to owner₹102");
  await expect(page.getByTestId("settlement")).not.toContainText("Refund to reader");
  const db = adminClient();
  const { data: rental } = await db.from("rentals").select("status, book_id").eq("id", rentalId).single();
  expect(rental?.status).toBe("closed");
  const { data: book } = await db.from("books").select("is_available").eq("id", rental!.book_id).single();
  expect(book?.is_available).toBe(true);
  const { data: profile } = await db.from("profiles").select("clean_returns").eq("id", renter.id).single();
  expect(profile?.clean_returns).toBe(0);
});

test("a clean, on-time return counts towards a lower deposit", async () => {
  const { owner, renter, admin, rentalId } = await paidRental();
  const db = adminClient();
  await db.from("profiles").update({ clean_returns: 2 }).eq("id", renter.id);

  const a = await uploadPhoto(owner.client, rentalId);
  expect(a.error).toBeNull();
  expect((await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [a.path] })).error).toBeNull();
  const b = await uploadPhoto(owner.client, rentalId);
  expect((await owner.client.rpc("mark_returned", { rental_id: rentalId, photos: [b.path], damaged: false })).error).toBeNull();
  expect((await admin.client.rpc("settle_rental", { rental_id: rentalId, grade: "normal" })).error).toBeNull();
  const { data: settled } = await db.from("rentals").select("refund_amount, payout_amount, late_days").eq("id", rentalId).single();
  expect(settled).toEqual({ refund_amount: 400, payout_amount: 42, late_days: 0 });
  for (const kind of ["deposit_refund", "owner_payout"]) {
    expect((await admin.client.rpc("record_settlement_payment", { rental_id: rentalId, kind, reference: newReference() })).error).toBeNull();
  }
  const { data: profile } = await db.from("profiles").select("clean_returns").eq("id", renter.id).single();
  expect(profile?.clean_returns).toBe(3);

  // Their next rental asks for only half the MRP as deposit.
  const another = await seedBook(owner.id, { title: unique("Nirmala"), author: "Premchand", category: "hindiLiterature", mrp: 400 });
  const { data: nextId } = await renter.client.rpc("request_rental", { book_id: another, days: 7 });
  const { data: next } = await db.from("rentals").select("deposit").eq("id", nextId).single();
  expect(next?.deposit).toBe(200);
});

test("a late return pays a late fee from the deposit", async () => {
  const { owner, admin, rentalId } = await paidRental();
  const db = adminClient();
  const a = await uploadPhoto(owner.client, rentalId);
  await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [a.path] });
  // Pretend it was due 3 days ago.
  await db.from("rentals").update({ due_at: new Date(Date.now() - 3 * 86_400_000).toISOString() }).eq("id", rentalId);
  const b = await uploadPhoto(owner.client, rentalId);
  expect((await owner.client.rpc("mark_returned", { rental_id: rentalId, photos: [b.path], damaged: false })).error).toBeNull();
  await admin.client.rpc("settle_rental", { rental_id: rentalId, grade: "normal" });
  const { data } = await db.from("rentals").select("late_days, late_fee, refund_amount, payout_amount").eq("id", rentalId).single();
  // 2% of ₹400 = ₹8 a day; the owner gets 70% of it.
  expect(data).toEqual({ late_days: 3, late_fee: 24, refund_amount: 376, payout_amount: 42 + 17 });
});

test("a book more than 14 days late can be settled as lost", async ({ page }) => {
  const { owner, admin, rentalId, title } = await paidRental();
  const db = adminClient();
  const a = await uploadPhoto(owner.client, rentalId);
  await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [a.path] });
  await db.from("rentals").update({ due_at: new Date(Date.now() - 20 * 86_400_000).toISOString() }).eq("id", rentalId);

  await logIn(page, admin.email, "/en/admin/rentals");
  const row = page.getByTestId("rental").filter({ hasText: title });
  await expect(row).toContainText("20 days late: can be settled as lost");
  await row.getByRole("link", { name: "Open" }).click();
  await page.getByRole("button", { name: "Settle as lost" }).click();
  await expect(page.getByTestId("settlement")).toContainText("Settlement: Lost or unusable");
  await expect(page.getByTestId("payouts")).toContainText("Pay ₹442 to the owner");
  await expect(page.getByTestId("payouts")).not.toContainText("Refund");
  const { data } = await db.from("rentals").select("refund_amount, payout_amount").eq("id", rentalId).single();
  expect(data).toEqual({ refund_amount: 0, payout_amount: 442 });
});

test("only the right people can see photos and move a rental along", async () => {
  const { owner, renter, rentalId } = await paidRental();
  const stranger = await newUser("Stranger", { profile: true });

  // Only the owner can upload condition photos, and only into this rental's folder.
  expect((await uploadPhoto(renter.client, rentalId)).error).not.toBeNull();
  expect((await uploadPhoto(stranger.client, rentalId)).error).not.toBeNull();
  const photo = await uploadPhoto(owner.client, rentalId);
  expect(photo.error).toBeNull();

  // The reader can't hand over, and nobody can use a photo from somewhere else.
  expect((await renter.client.rpc("hand_over", { rental_id: rentalId, photos: [photo.path] })).error?.message).toContain("rental_not_found");
  expect((await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [] })).error?.message).toContain("photos_needed");
  expect((await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [`${renter.id}/x.jpg`] })).error?.message).toContain("bad_photo");
  expect((await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [photo.path] })).error).toBeNull();

  // The reader can see the photos; a stranger can't.
  expect((await renter.client.from("condition_photos").select("id").eq("rental_id", rentalId)).data).toHaveLength(1);
  expect((await renter.client.storage.from("condition-photos").download(photo.path)).error).toBeNull();
  expect((await stranger.client.from("condition_photos").select("id").eq("rental_id", rentalId)).data).toHaveLength(0);
  expect((await stranger.client.storage.from("condition-photos").download(photo.path)).error).not.toBeNull();

  // Nobody but an admin can settle or record payouts, and nobody can write to the tables directly.
  expect((await owner.client.rpc("settle_rental", { rental_id: rentalId, grade: "lost" })).error?.message).toContain("not_admin");
  expect((await renter.client.rpc("record_settlement_payment", { rental_id: rentalId, kind: "deposit_refund", reference: newReference() })).error?.message).toContain("not_admin");
  expect((await renter.client.from("rentals").update({ status: "closed" }).eq("id", rentalId).select()).data ?? []).toHaveLength(0);
  expect((await renter.client.from("profiles").update({ clean_returns: 50 }).eq("id", renter.id)).error).not.toBeNull();
});

test("people add their UPI ID and see their deposit level on their profile", async ({ page }) => {
  const reader = await newUser("Reader", { profile: true });
  await logIn(page, reader.email, "/en/profile");
  await expect(page.getByTestId("deposit-level")).toContainText("Clean, on-time returns so far: 0. After 3 more, it drops to half.");
  await field(page, "Your UPI ID (for refunds and payouts)").fill("reader");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("That doesn't look like a UPI ID.")).toBeVisible();
  await field(page, "Your UPI ID (for refunds and payouts)").fill(" Reader.Name@OkAxis ");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const { data } = await adminClient().from("profiles").select("upi_id").eq("id", reader.id).single();
  expect(data?.upi_id).toBe("reader.name@okaxis");
});
