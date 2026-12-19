import { expect, test, type Browser, type Page } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logIn, newUser, seedBook, testPhoto } from "./helpers";

const unique = (word: string) => `${word} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const newReference = () => String(Math.floor(1e11 + Math.random() * 9e11));

async function pageFor(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, email, next);
  return page;
}

async function photo(client: SupabaseClient, rentalId: string) {
  const path = `${rentalId}/${crypto.randomUUID()}.jpg`;
  await client.storage.from("condition-photos").upload(path, testPhoto(60, 80), { contentType: "image/jpeg" });
  return path;
}

/** A ₹400 book rented for 14 days, paid, handed over and returned "damaged". */
async function returnedRental() {
  const title = unique("Godaan");
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title, author: "Premchand", category: "hindiLiterature", mrp: 400 });
  const renter = await newUser("Priya", { profile: true });
  const admin = await newUser("Sam", { admin: true });
  const { data: rentalId } = await renter.client.rpc("request_rental", { book_id: bookId, days: 14 });
  await owner.client.rpc("respond_rental", { rental_id: rentalId, accept: true });
  const { data: paymentId } = await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() });
  await admin.client.rpc("check_payment", { payment_id: paymentId, received: true });
  await owner.client.rpc("hand_over", { rental_id: rentalId, photos: [await photo(owner.client, rentalId)] });
  await owner.client.rpc("mark_returned", { rental_id: rentalId, photos: [await photo(owner.client, rentalId)], damaged: true });
  return { owner, renter, admin, rentalId: rentalId as string, title };
}

test("each rental step notifies the right person", async ({ page }) => {
  const { owner, renter, title } = await returnedRental();
  const kinds = async (client: SupabaseClient) =>
    ((await client.from("notifications").select("kind").order("created_at")).data ?? []).map((n) => n.kind);
  expect(await kinds(owner.client)).toEqual(["new_request", "hand_over_now"]);
  expect(await kinds(renter.client)).toEqual(["accepted", "paid", "handed_over", "returned"]);

  // The reader sees a count on the bell, opens the list, and the count goes away.
  await logIn(page, renter.email, "/en/rentals");
  await expect(page.getByTestId("unread").filter({ visible: true })).toHaveText("4");
  await page.getByTestId("bell").filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/en\/notifications$/);
  await expect(page.getByTestId("notification").first()).toContainText(`The owner has “${title}” back.`);
  await expect(page.getByTestId("notification")).toHaveCount(4);
  await expect.poll(async () => (await renter.client.from("notifications").select("id").is("read_at", null)).data?.length).toBe(0);
  await page.goto("/en/rentals");
  await expect(page.getByTestId("unread")).toHaveCount(0);

  // Nobody can read someone else's notifications or make new ones.
  expect((await owner.client.from("notifications").select("id").eq("user_id", renter.id)).data).toHaveLength(0);
  expect((await owner.client.from("notifications").insert({ user_id: renter.id, kind: "paid" })).error).not.toBeNull();
});

test("a reader reports a problem and the admin changes the grade before paying out", async ({ page, browser }) => {
  const { renter, admin, rentalId, title } = await returnedRental();
  await admin.client.rpc("settle_rental", { rental_id: rentalId, grade: "minor" });

  await logIn(page, renter.email, `/en/rentals/${rentalId}`);
  await page.getByText("Report a problem with this rental").click();
  await page.getByLabel("What went wrong?").fill("The pen marks were already there when I got it.");
  await page.getByRole("button", { name: "Send to our team" }).click();
  await expect(page.getByText("Thanks. Our team will look into it")).toBeVisible();
  await expect(page.getByTestId("dispute")).toContainText("Our team will look into it and reply here.");

  // The admin sees it on the dashboard, compares photos, and grades the return again.
  const adminPage = await pageFor(browser, admin.email, "/en/admin");
  await expect(adminPage.getByTestId("tile-disputes")).not.toContainText(/^0/);
  await adminPage.getByTestId("open-dispute").filter({ hasText: title }).click();
  await expect(adminPage).toHaveURL(new RegExp(`/en/rentals/${rentalId}#problem$`));
  await adminPage.getByLabel("Your answer (both people can see it)").fill("The hand-over photos show the marks, so no charge.");
  await adminPage.getByLabel(/Change how the return was graded/).selectOption("normal");
  await adminPage.getByRole("button", { name: "Send answer and close" }).click();
  await expect(adminPage.getByText("Answered. Both people can see your answer.")).toBeVisible();
  await expect(adminPage.getByTestId("settlement")).toContainText("Settlement: Normal wear");
  await expect(adminPage.getByTestId("payouts")).toContainText("Refund ₹400 to the reader");

  await page.reload();
  await expect(page.getByTestId("dispute")).toContainText("Our answer: The hand-over photos show the marks, so no charge. (return changed to: Normal wear)");
  const { data } = await renter.client.from("notifications").select("kind").eq("kind", "dispute_resolved");
  expect(data).toHaveLength(1);
});

test("the grade can't change once money has gone out, and only admins answer", async () => {
  const { renter, owner, admin, rentalId } = await returnedRental();
  await admin.client.rpc("settle_rental", { rental_id: rentalId, grade: "minor" });
  await admin.client.rpc("record_settlement_payment", { rental_id: rentalId, kind: "deposit_refund", reference: newReference() });
  const { data: disputeId } = await owner.client.rpc("raise_dispute", { rental_id: rentalId, reason: "The damage is worse than minor." });
  expect((await owner.client.rpc("raise_dispute", { rental_id: rentalId, reason: "Another one about the same." })).error?.message).toContain("already_open");
  expect((await renter.client.rpc("resolve_dispute", { dispute_id: disputeId, decision: "Done" })).error?.message).toContain("not_admin");
  expect((await admin.client.rpc("resolve_dispute", { dispute_id: disputeId, decision: "Checked", new_grade: "major" })).error?.message).toContain("cannot_regrade");
  expect((await admin.client.rpc("resolve_dispute", { dispute_id: disputeId, decision: "Checked the photos; minor is right." })).error).toBeNull();
  const stranger = await newUser("Stranger", { profile: true });
  expect((await stranger.client.from("disputes").select("id").eq("rental_id", rentalId)).data).toHaveLength(0);
  expect((await stranger.client.rpc("raise_dispute", { rental_id: rentalId, reason: "I am not part of this rental." })).error?.message).toContain("rental_not_found");
});

test("the admin dashboard shows what needs doing and the money so far", async ({ page }) => {
  const { admin } = await returnedRental();
  await logIn(page, admin.email, "/en/admin");
  await expect(page.getByTestId("tile-returns")).not.toContainText(/^0/);
  await expect(page.getByTestId("money")).toContainText("Received from readers");
  await page.getByTestId("tile-returns").click();
  await expect(page).toHaveURL(/\/en\/admin\/rentals$/);
});

test("people who aren't admins can't open the dashboard", async ({ page }) => {
  const reader = await newUser("Reader", { profile: true });
  await logIn(page, reader.email, "/en/profile");
  await page.goto("/en/admin");
  await expect(page.getByTestId("tile-books")).toHaveCount(0);
  await expect(page.getByTestId("money")).toHaveCount(0);
});

test("terms and privacy pages are linked from every page, in both languages", async ({ page }) => {
  await page.goto("/en");
  await page.getByRole("link", { name: "Terms of use" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of use" })).toBeVisible();
  await expect(page.getByText("2% of the MRP for each day late")).toBeVisible();
  await page.getByRole("link", { name: "Privacy policy" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();
  await page.goto("/hi/privacy");
  await expect(page.getByRole("heading", { level: 1, name: "निजता नीति" })).toBeVisible();
});
