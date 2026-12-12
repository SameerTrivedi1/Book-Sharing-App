import { expect, test } from "@playwright/test";
import { PASSWORD, field, linkFromEmail, newEmail, signUp, submit } from "./helpers";

test("sign up, fill in the profile, and it is saved", async ({ page }) => {
  const email = newEmail("signup");
  await signUp(page, email);
  await expect(page.getByText("Welcome! Tell us a little about yourself.")).toBeVisible();
  await expect(field(page, "Full name")).toHaveValue("Sam Trivedi");
  await expect(field(page, "Email")).toHaveValue(email);

  // The header now shows the person instead of "Log in".
  await expect(page.getByRole("link", { name: "My profile" })).toBeVisible();

  await field(page, "Area in Kanpur").selectOption("kakadeo");
  await field(page, "Mobile number").fill("+91 98765 43210");
  await page.getByRole("button", { name: "Save changes" }).filter({ visible: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  // The form keeps showing what was saved, without a reload.
  await expect(field(page, "Area in Kanpur")).toHaveValue("kakadeo");
  await expect(field(page, "Mobile number")).toHaveValue("9876543210");

  await page.reload();
  await expect(field(page, "Area in Kanpur")).toHaveValue("kakadeo");
  await expect(field(page, "Mobile number")).toHaveValue("9876543210");
});

test("sign-up form explains mistakes (in Hindi too)", async ({ page }) => {
  await page.goto("/hi/signup");
  await field(page, "ईमेल").fill("not-an-email");
  await field(page, "पासवर्ड").fill("short");
  await page.getByRole("button", { name: "खाता बनाएँ" }).click();
  await expect(page.getByText("कृपया अपना नाम लिखें।")).toBeVisible();
  await expect(page.getByText("कृपया सही ईमेल पता लिखें।")).toBeVisible();
  await expect(page.getByText("पासवर्ड कम से कम 8 अक्षर का होना चाहिए।")).toBeVisible();
  // What was typed is kept.
  await expect(field(page, "ईमेल")).toHaveValue("not-an-email");
});

test("the same email can't sign up twice", async ({ page, browser }) => {
  const email = newEmail("twice");
  await signUp(page, email);
  const other = await (await browser.newContext()).newPage();
  await other.goto("/en/signup");
  await field(other, "Your name").fill("Someone");
  await field(other, "Email").fill(email);
  await field(other, "Password").fill(PASSWORD);
  await other.getByRole("button", { name: "Create account" }).click();
  await expect(other.getByText("An account with this email already exists.")).toBeVisible();
});

test("log out, wrong password, then log in", async ({ page }) => {
  const email = newEmail("login");
  await signUp(page, email);
  await page.getByRole("button", { name: "Log out" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/en$/);
  await page.getByRole("link", { name: "Log in" }).click();

  await field(page, "Email").fill(email);
  await field(page, "Password").fill("wrong-password");
  await submit(page).click();
  await expect(page.getByText("Email or password is wrong.")).toBeVisible();

  await field(page, "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("link", { name: "My profile" })).toBeVisible();
});

test("the profile page asks visitors to log in first, then returns there", async ({ page }) => {
  const email = newEmail("guard");
  await signUp(page, email);
  await page.getByRole("button", { name: "Log out" }).filter({ visible: true }).click();

  await page.goto("/en/profile");
  await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fprofile|\/en\/login\?next=\/en\/profile/);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/profile$/);
});

test("a wrong phone number is explained, not saved", async ({ page }) => {
  await signUp(page, newEmail("phone"));
  await field(page, "Mobile number").fill("12345");
  await page.getByRole("button", { name: "Save changes" }).filter({ visible: true }).click();
  await expect(page.getByText("Enter a 10-digit Indian mobile number")).toBeVisible();
  await page.reload();
  await expect(field(page, "Mobile number")).toHaveValue("");
});

test("choosing Hindi as preferred language switches the site to Hindi", async ({ page }) => {
  await signUp(page, newEmail("lang"));
  await page.getByRole("radio", { name: "हिंदी" }).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Save changes" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/hi\/profile\?saved=1$/);
  await expect(page.getByText("सेव हो गया।")).toBeVisible();
});

test("forgot password: the email link lets you set a new one", async ({ page, browser }) => {
  const email = newEmail("reset");
  await signUp(page, email);
  await page.getByRole("button", { name: "Log out" }).filter({ visible: true }).click();

  await page.goto("/en/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/en\/forgot-password$/);
  await field(page, "Email").fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("a reset link is on its way")).toBeVisible();

  const link = await linkFromEmail(email);
  await page.goto(link);
  await page.getByRole("button", { name: "Continue" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/en\/reset-password$/);
  await field(page, "New password").fill("a-brand-new-password");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("Your password has been changed.")).toBeVisible();

  // The new password works in a fresh browser.
  const fresh = await (await browser.newContext()).newPage();
  await fresh.goto("/en/login");
  await field(fresh, "Email").fill(email);
  await field(fresh, "Password").fill("a-brand-new-password");
  await submit(fresh).click();
  await expect(fresh).toHaveURL(/\/en$/);
});

test("the confirmation email works in a different browser, and only once", async ({ page, browser }) => {
  const email = newEmail("otherbrowser");
  await page.goto("/hi/signup");
  await field(page, "आपका नाम").fill("Other Browser");
  await field(page, "ईमेल").fill(email);
  await field(page, "पासवर्ड").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(/\/hi\/check-email$/);
  await expect(page.getByText("हमने आपके ईमेल पर पुष्टि का लिंक भेजा है।")).toBeVisible();

  // Open the email somewhere else, e.g. the Gmail app on a phone.
  const link = await linkFromEmail(email);
  expect(link).toContain("/hi/confirm?"); // the email follows the person's language
  const phone = await (await browser.newContext()).newPage();
  await phone.goto(link);
  await phone.getByRole("button", { name: "मेरे ईमेल की पुष्टि करें" }).click();
  await expect(phone).toHaveURL(/\/hi\/profile\?welcome=1$/);

  // Using the same link again explains that it's used up.
  const again = await (await browser.newContext()).newPage();
  await again.goto(link);
  await again.getByRole("button", { name: "मेरे ईमेल की पुष्टि करें" }).click();
  await expect(again.getByText("यह लिंक पुराना हो गया है")).toBeVisible();
});

test("you can't log in before confirming your email", async ({ page }) => {
  const email = newEmail("unconfirmed");
  await page.goto("/en/signup");
  await field(page, "Your name").fill("Not Yet");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(/\/en\/check-email$/);
  await page.goto("/en/login");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page.getByText("Please confirm your email first.")).toBeVisible();
});

test("an old or broken email link explains what happened", async ({ page }) => {
  await page.goto("/auth/callback?code=not-a-real-code&next=/en/reset-password");
  await expect(page).toHaveURL(/\/en\/login\?error=linkExpired$/);
  await expect(page.getByText("That link has expired or was already used.")).toBeVisible();
});

test("a link can't send people to another website", async ({ page }) => {
  await page.goto("/auth/callback?next=https://evil.example");
  await expect(page).toHaveURL(/localhost:3100\/en\/login/);
});
