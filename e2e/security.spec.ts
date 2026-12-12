import { execSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { PASSWORD, newEmail } from "./helpers";

// Talks to the database directly, the way a curious person with the public key could.
const URL = "http://127.0.0.1:54321";
const KEY = "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH";
// The practice database's admin key, read from the local Supabase (never the real project).
function localAdminKey(): string {
  const status = JSON.parse(execSync("npx supabase status -o json", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  return status.SECRET_KEY;
}

/** Makes a confirmed account and logs in as it. */
async function newUser(tag: string) {
  const admin = createClient(URL, localAdminKey(), { auth: { persistSession: false } });
  const email = newEmail(tag);
  const created = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: tag },
  });
  expect(created.error).toBeNull();
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  return { client, id: data.user!.id };
}

test.describe("profile data is private", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "only needs to run once");
  });

  test("people see only their own profile", async () => {
    const a = await newUser("alice");
    const b = await newUser("bob");
    const { data } = await a.client.from("profiles").select("id, full_name");
    expect(data).toEqual([{ id: a.id, full_name: "alice" }]);
    const { data: other } = await a.client.from("profiles").select("*").eq("id", b.id);
    expect(other).toEqual([]);
  });

  test("people can't edit someone else's profile", async () => {
    const a = await newUser("mallory");
    const b = await newUser("victim");
    await a.client.from("profiles").update({ full_name: "hacked" }).eq("id", b.id);
    const { data } = await b.client.from("profiles").select("full_name").single();
    expect(data?.full_name).toBe("victim");
  });

  test("people can't make themselves admin or fake clean returns", async () => {
    const a = await newUser("sneaky");
    const admin = await a.client.from("profiles").update({ is_admin: true }).eq("id", a.id);
    expect(admin.error).not.toBeNull();
    const returns = await a.client.from("profiles").update({ clean_returns: 99 }).eq("id", a.id);
    expect(returns.error).not.toBeNull();
  });

  test("visitors who aren't logged in see nothing", async () => {
    const anon = createClient(URL, KEY, { auth: { persistSession: false } });
    const { data } = await anon.from("profiles").select("*");
    expect(data ?? []).toEqual([]);
  });
});
