import "server-only";
import { createClient } from "@/lib/supabase/server";

export const RENTAL_STATUSES = ["requested", "accepted", "declined", "cancelled", "paid", "handed_over", "returned", "closed"] as const;
export type RentalStatus = (typeof RENTAL_STATUSES)[number];

export type Rental = {
  id: string;
  book_id: string;
  renter_id: string;
  owner_id: string;
  days: number;
  fee: number;
  deposit: number;
  owner_share: number;
  status: RentalStatus;
  renter_name: string;
  renter_area: string | null;
  decline_reason: string | null;
  created_at: string;
  decided_at: string | null;
  handed_over_at: string | null;
  due_at: string | null;
  returned_at: string | null;
  return_damaged: boolean | null;
  return_note: string | null;
  grade: "normal" | "minor" | "major" | "lost" | null;
  late_days: number | null;
  late_fee: number | null;
  damage_charge: number | null;
  refund_amount: number | null;
  payout_amount: number | null;
  settled_at: string | null;
  closed_at: string | null;
  book: { id: string; title: string; author: string; photos: string[]; mrp: number } | null;
};

const COLUMNS =
  "id, book_id, renter_id, owner_id, days, fee, deposit, owner_share, status, renter_name, renter_area, decline_reason, created_at, " +
  "decided_at, handed_over_at, due_at, returned_at, return_damaged, return_note, grade, late_days, late_fee, damage_charge, " +
  "refund_amount, payout_amount, settled_at, closed_at, " +
  "book:books!rentals_book_id_fkey(id, title, author, photos, mrp)";

/** Rentals the person asked for, newest first. */
export async function getMyRentals(renterId: string): Promise<Rental[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("rentals").select(COLUMNS).eq("renter_id", renterId).order("created_at", { ascending: false });
  return (data ?? []) as unknown as Rental[];
}

/** Requests for the person's books: open ones first (oldest first), then the rest. */
export async function getRequestsForOwner(ownerId: string): Promise<Rental[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("rentals").select(COLUMNS).eq("owner_id", ownerId).order("created_at", { ascending: false });
  const rows = (data ?? []) as unknown as Rental[];
  const open = rows.filter((r) => r.status === "requested").reverse();
  return [...open, ...rows.filter((r) => r.status !== "requested")];
}

/** The person's latest rental of this book that is still going (asked, accepted, paid…), if any. */
export async function getMyOpenRental(bookId: string, renterId: string): Promise<Rental | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("rentals")
    .select(COLUMNS)
    .eq("book_id", bookId)
    .eq("renter_id", renterId)
    .in("status", ["requested", "accepted", "paid", "handed_over", "returned"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as unknown as Rental | null) ?? null;
}

/** How many requests are waiting for this owner's answer. */
export async function countOpenRequests(ownerId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("rentals")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .eq("status", "requested");
  return count ?? 0;
}

/** One rental the person is part of (as reader, owner or admin), or null. */
export async function getRental(id: string): Promise<Rental | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("rentals").select(COLUMNS).eq("id", id).maybeSingle();
  return (data as unknown as Rental | null) ?? null;
}

export type ConditionPhoto = { id: string; stage: "handover" | "return"; path: string; url: string | null; created_at: string };

/** Condition photos of a rental, with short-lived links (the photos are private). */
export async function getConditionPhotos(rentalId: string): Promise<ConditionPhoto[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("condition_photos")
    .select("id, stage, path, created_at")
    .eq("rental_id", rentalId)
    .order("created_at", { ascending: true });
  const rows = (data ?? []) as Omit<ConditionPhoto, "url">[];
  if (rows.length === 0) return [];
  const { data: signed } = await supabase.storage.from("condition-photos").createSignedUrls(rows.map((r) => r.path), 60 * 60);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map((r) => ({ ...r, url: urls.get(r.path) ?? null }));
}

/** Rentals an admin needs to act on: returns to check, refunds and payouts to send, and late books. */
export async function getRentalsForAdmin(): Promise<Rental[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("rentals")
    .select(COLUMNS)
    .in("status", ["handed_over", "returned"])
    .order("due_at", { ascending: true });
  return (data ?? []) as unknown as Rental[];
}

/** How many returns are waiting for an admin (to check, or to pay out). */
export async function countReturnsToSettle(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("rentals").select("id", { count: "exact", head: true }).eq("status", "returned");
  return count ?? 0;
}

/** The people in a rental, for admins sending refunds and payouts. Admins only (RLS). */
export async function getRentalPeople(rental: Rental) {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, phone, upi_id").in("id", [rental.renter_id, rental.owner_id]);
  type Person = { id: string; full_name: string; phone: string | null; upi_id: string | null };
  const people = (data ?? []) as Person[];
  return { renter: people.find((p) => p.id === rental.renter_id) ?? null, owner: people.find((p) => p.id === rental.owner_id) ?? null };
}

/** How many paid rentals this owner still has to hand over. */
export async function countToHandOver(ownerId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("rentals")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", ownerId)
    .eq("status", "paid");
  return count ?? 0;
}
