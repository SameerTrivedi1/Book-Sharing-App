import { expect, test, type Browser, type Page } from "@playwright/test";
import { adminClient, field, logIn, newUser, seedBook } from "./helpers";

const unique = (word: string) => `${word} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
/** A made-up 12-digit UPI reference, different every time. */
const newReference = () => String(Math.floor(1e11 + Math.random() * 9e11));

async function pageFor(browser: Browser, email: string, next: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await logIn(page, email, next);
  return page;
}

/** An owner's book that a reader asked to rent for 14 days and the owner accepted. MRP ₹400: fee ₹60 + deposit ₹400. */
async function acceptedRental(title = unique("Godaan")) {
  const owner = await newUser("Owner", { profile: true });
  const bookId = await seedBook(owner.id, { title, author: "Premchand", category: "hindiLiterature", mrp: 400 });
  const renter = await newUser("Priya", { profile: true });
  const { data: rentalId, error } = await renter.client.rpc("request_rental", { book_id: bookId, days: 14 });
  expect(error).toBeNull();
  expect((await owner.client.rpc("respond_rental", { rental_id: rentalId, accept: true })).error).toBeNull();
  return { owner, renter, bookId, rentalId: rentalId as string, title };
}

test("a reader pays by UPI and an admin confirms it", async ({ page, browser }) => {
  const { owner, renter, rentalId, title } = await acceptedRental();
  await logIn(page, renter.email, "/en/rentals");
  const row = page.getByTestId("rental").filter({ hasText: title });
  await expect(row.getByText("Accepted, please pay")).toBeVisible();
  await row.getByRole("link", { name: "Pay ₹460" }).click();

  await expect(page).toHaveURL(new RegExp(`/en/rentals/${rentalId}/pay$`));
  await expect(page.getByTestId("pay-amount")).toHaveText("₹460");
  await expect(page.getByText("Rental fee ₹60 + refundable deposit ₹400")).toBeVisible();
  await expect(page.getByTestId("upi-id")).toContainText("bookshare.test@upi");
  const link = await page.getByTestId("upi-link").getAttribute("href");
  expect(link).toMatch(/^upi:\/\/pay\?pa=bookshare\.test%40upi&pn=BookShare%20Kanpur&am=460\.00&cu=INR&tn=Rental%20[0-9A-F]{8}$/);

  // A wrong reference is explained.
  await field(page, "12-digit UPI reference number (UTR)").fill("12345");
  await page.getByRole("button", { name: "I've paid, send reference" }).click();
  await expect(page.getByText("That doesn't look like a UPI reference. It should be 12 digits.")).toBeVisible();

  const reference = newReference();
  await field(page, "12-digit UPI reference number (UTR)").fill(`${reference.slice(0, 4)} ${reference.slice(4, 8)} ${reference.slice(8)}`);
  await page.getByRole("button", { name: "I've paid, send reference" }).click();
  await expect(page).toHaveURL(/\/en\/rentals\?paid=1$/);
  await expect(page.getByText("Thanks! We'll confirm your payment soon.")).toBeVisible();
  await expect(page.getByTestId("rental").filter({ hasText: title }).getByText("Payment being checked")).toBeVisible();

  // The admin is pointed to it, checks the bank, and confirms.
  const admin = await newUser("Sam", { admin: true });
  const adminPage = await pageFor(browser, admin.email, "/en/my-books");
  await adminPage.getByTestId("payments-waiting").click();
  const toCheck = adminPage.getByTestId("payment-to-check").filter({ hasText: reference });
  await expect(toCheck.getByText("₹460")).toBeVisible();
  await expect(toCheck.getByText(`From Priya for “${title}”`)).toBeVisible();
  await toCheck.getByRole("button", { name: "Received" }).click();
  await expect(adminPage.getByText("Payment confirmed. The rental is now paid.")).toBeVisible();
  await expect(adminPage.getByTestId("payment-record").filter({ hasText: reference })).toContainText("Confirmed");

  await page.reload();
  await expect(page.getByTestId("rental").filter({ hasText: title }).getByText("Paid", { exact: true })).toBeVisible();
  const ownerPage = await pageFor(browser, owner.email, "/en/requests");
  await expect(ownerPage.getByTestId("rental").filter({ hasText: title }).getByText("Paid", { exact: true })).toBeVisible();
});

test("a payment the admin can't find goes back to the reader with a note", async ({ page, browser }) => {
  const { renter, rentalId } = await acceptedRental();
  const wrong = newReference();
  expect((await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: wrong })).error).toBeNull();

  const admin = await newUser("Sam", { admin: true });
  const adminPage = await pageFor(browser, admin.email, "/en/admin/payments");
  const toCheck = adminPage.getByTestId("payment-to-check").filter({ hasText: wrong });
  await toCheck.getByText("Not received", { exact: true }).click();
  await toCheck.getByLabel("Note for the reader (optional)").fill("Amount was ₹100 short.");
  await toCheck.getByRole("button", { name: "Mark as not received" }).click();
  await expect(adminPage.getByText("Marked as not received.")).toBeVisible();

  await logIn(page, renter.email, `/en/rentals/${rentalId}/pay`);
  await expect(page.getByText(`We couldn't find your payment (reference ${wrong}). Amount was ₹100 short.`)).toBeVisible();
  // They can send a new reference.
  await field(page, "12-digit UPI reference number (UTR)").fill(newReference());
  await page.getByRole("button", { name: "I've paid, send reference" }).click();
  await expect(page).toHaveURL(/paid=1/);
});

test("the pay page works in Hindi", async ({ page }) => {
  const { renter, rentalId } = await acceptedRental();
  await logIn(page, renter.email, `/hi/rentals/${rentalId}/pay`);
  await expect(page.getByRole("heading", { name: "किराए का पेमेंट करें" })).toBeVisible();
  await expect(page.getByText("1. इस UPI ID पर ₹460 भेजें")).toBeVisible();
  await expect(page.getByRole("link", { name: "UPI ऐप से पेमेंट करें" })).toBeVisible();
});

test.describe("payments are protected", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "only needs to run once");
  });

  test("only the reader can pay, only for an accepted rental, and each reference only once", async () => {
    const { owner, renter, rentalId } = await acceptedRental();
    const stranger = await newUser("stranger", { profile: true });
    expect((await stranger.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() })).error?.message).toContain("rental_not_found");
    expect((await owner.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() })).error?.message).toContain("rental_not_found");

    const used = newReference();
    expect((await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: used })).error).toBeNull();
    expect((await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() })).error?.message).toContain("already_submitted");
    // Can't cancel while a payment is being checked.
    expect((await renter.client.rpc("cancel_rental", { rental_id: rentalId })).error?.message).toContain("payment_waiting");

    const other = await acceptedRental();
    expect((await other.renter.client.rpc("submit_payment", { rental_id: other.rentalId, reference: used })).error?.message).toContain("reference_used");

    const ownerB = await newUser("ownerB", { profile: true });
    const bookB = await seedBook(ownerB.id, { title: unique("Requested"), author: "A", category: "fiction", mrp: 300 });
    const { data: requested } = await renter.client.rpc("request_rental", { book_id: bookB, days: 7 });
    expect((await renter.client.rpc("submit_payment", { rental_id: requested, reference: newReference() })).error?.message).toContain("not_payable");
  });

  test("only admins confirm payments, nobody writes them directly, and strangers can't see them", async () => {
    const { owner, renter, rentalId } = await acceptedRental();
    const { data: paymentId } = await renter.client.rpc("submit_payment", { rental_id: rentalId, reference: newReference() });
    expect((await renter.client.rpc("check_payment", { payment_id: paymentId, received: true })).error?.message).toContain("not_admin");
    expect((await owner.client.rpc("check_payment", { payment_id: paymentId, received: true })).error?.message).toContain("not_admin");
    const insert = await renter.client.from("payments").insert({ rental_id: rentalId, payer_id: renter.id, amount: 1, reference: newReference(), status: "confirmed" });
    expect(insert.error).not.toBeNull();
    const update = await renter.client.from("payments").update({ status: "confirmed" }).eq("id", paymentId);
    expect(update.error).not.toBeNull();

    const stranger = await newUser("stranger", { profile: true });
    expect((await stranger.client.from("payments").select("id").eq("id", paymentId)).data).toEqual([]);
    expect((await owner.client.from("payments").select("id").eq("id", paymentId)).data).toHaveLength(1);
    const { data } = await adminClient().from("rentals").select("status").eq("id", rentalId).single();
    expect(data?.status).toBe("accepted");
  });
});
