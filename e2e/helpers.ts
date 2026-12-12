import { expect, type Page } from "@playwright/test";

export const MAILPIT = "http://127.0.0.1:54324";
export const PASSWORD = "reading-is-fun-123";

/** A fresh email address for every test, so tests never clash. */
export function newEmail(tag: string) {
  return `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

/** The visible form box with this label (hidden copies of earlier pages are ignored). */
export function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true }).filter({ visible: true });
}

/** The visible main button of the form. */
export function submit(page: Page) {
  return page.locator("form button[type=submit]").filter({ visible: true });
}

export async function signUp(page: Page, email: string, name = "Sam Trivedi", lang = "en") {
  await page.goto(`/${lang}/signup`);
  const hi = lang === "hi";
  await field(page, hi ? "आपका नाम" : "Your name").fill(name);
  await field(page, hi ? "ईमेल" : "Email").fill(email);
  await field(page, hi ? "पासवर्ड" : "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/check-email$`));
  // Open the confirmation email and tap its button, like a real person would.
  await page.goto(await linkFromEmail(email));
  await expect(page).toHaveURL(new RegExp(`/${lang}/confirm\\?`));
  await submit(page).click();
  await expect(page).toHaveURL(new RegExp(`/${lang}/profile\\?welcome=1$`));
}

/** Waits for an email in the practice mailbox and returns the first link in it. */
export async function linkFromEmail(to: string): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    const { messages } = (await res.json()) as { messages: { ID: string }[] };
    if (messages?.length) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
      const match = String(msg.HTML || msg.Text).match(/href="([^"]+)"/) ??
        String(msg.Text).match(/(https?:\/\/\S+)/);
      if (match) return match[1].replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email arrived for ${to}`);
}
