import { execSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

// The practice database, reached directly the way a curious person with the public key could.
export const URL = "http://127.0.0.1:54321";
export const KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";

let adminKey: string | undefined;
/** The practice database's admin key, read from the local Supabase (never the real project). */
function localAdminKey(): string {
  adminKey ??= JSON.parse(
    execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
  ).SECRET_KEY as string;
  return adminKey;
}

export function adminClient(): SupabaseClient {
  return createClient(URL, localAdminKey(), { auth: { persistSession: false } });
}

/** Makes a confirmed account (optionally with a full profile, or as an admin) and logs in as it. */
export async function newUser(
  tag: string,
  options: { profile?: boolean; admin?: boolean } = {},
): Promise<{ client: SupabaseClient; id: string; email: string }> {
  const admin = adminClient();
  const email = newEmail(tag);
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: tag },
  });
  expect(created.error).toBeNull();
  const id = created.data.user!.id;
  if (options.profile || options.admin) {
    const { error } = await admin
      .from("profiles")
      .update({ area: "kakadeo", phone: "9876543210", is_admin: !!options.admin })
      .eq("id", id);
    expect(error).toBeNull();
  }
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  return { client, id, email };
}

/** Logs in through the website. */
export async function logIn(page: Page, email: string, next?: string) {
  await page.goto(`/en/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(PASSWORD);
  await submit(page).click();
  await expect(page).toHaveURL((url) => url.pathname === (next ?? "/en"));
}

/** A plain-colour PNG photo, for upload tests. */
export function testPhoto(width = 1200, height = 1600, rgb: [number, number, number] = [200, 80, 40]): Buffer {
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([len, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Puts a book straight into the practice database, as if an owner listed it and an admin approved it. */
export async function seedBook(ownerId: string, book: { title: string; author: string; category: string; mrp: number; status?: string }) {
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

