import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { KEY, URL, newUser } from "./helpers";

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

test.describe("book listings are protected", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "only needs to run once");
  });

  const book = (ownerId: string, extra: Record<string, unknown> = {}) => ({
    title: "Test",
    author: "Someone",
    category: "fiction",
    mrp: 300,
    condition: "good",
    photos: [`${ownerId}/00000000-0000-4000-8000-000000000000.jpg`],
    ...extra,
  });

  test("owners can't approve their own book", async () => {
    const a = await newUser("cheater");
    const insert = await a.client.from("books").insert(book(a.id, { status: "approved" }));
    expect(insert.error).not.toBeNull();
    await a.client.from("books").insert(book(a.id));
    const update = await a.client.from("books").update({ status: "approved" }).eq("owner_id", a.id);
    expect(update.error).not.toBeNull();
    const review = await a.client.rpc("review_book", { book_id: crypto.randomUUID(), approve: true });
    expect(review.error).not.toBeNull();
  });

  test("people can't list books as someone else, or with someone else's photos", async () => {
    const a = await newUser("faker");
    const b = await newUser("target");
    const asOther = await a.client.from("books").insert({ ...book(b.id), owner_id: b.id });
    expect(asOther.error).not.toBeNull();
    const otherPhotos = await a.client.from("books").insert(book(b.id));
    expect(otherPhotos.error).not.toBeNull();
  });

  test("people can't upload into, or delete from, someone else's photo folder", async () => {
    const a = await newUser("uploader");
    const b = await newUser("folder-owner");
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: "image/png" });
    const upload = await a.client.storage.from("book-photos").upload(`${b.id}/x.png`, png);
    expect(upload.error).not.toBeNull();
    const own = await b.client.storage.from("book-photos").upload(`${b.id}/y.png`, png);
    expect(own.error).toBeNull();
    await a.client.storage.from("book-photos").remove([`${b.id}/y.png`]);
    const { data } = await b.client.storage.from("book-photos").list(b.id);
    expect(data?.map((f) => f.name)).toContain("y.png");
  });

  test("only images can be uploaded", async () => {
    const a = await newUser("scripter");
    const html = new Blob(["<script>alert(1)</script>"], { type: "text/html" });
    const upload = await a.client.storage.from("book-photos").upload(`${a.id}/x.html`, html);
    expect(upload.error).not.toBeNull();
  });

  test("people can't delete someone else's book, and pending books stay hidden", async () => {
    const a = await newUser("deleter");
    const b = await newUser("lister");
    await b.client.from("books").insert(book(b.id));
    await a.client.from("books").delete().eq("owner_id", b.id);
    expect((await b.client.from("books").select("id").eq("owner_id", b.id)).data).toHaveLength(1);
    const anon = createClient(URL, KEY, { auth: { persistSession: false } });
    expect((await anon.from("books").select("id").eq("owner_id", b.id)).data).toEqual([]);
    expect((await a.client.from("books").select("id").eq("owner_id", b.id)).data).toEqual([]);
  });
});
