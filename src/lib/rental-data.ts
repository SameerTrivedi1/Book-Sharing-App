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
  book: { id: string; title: string; author: string; photos: string[]; mrp: number } | null;
};

const COLUMNS =
  "id, book_id, renter_id, owner_id, days, fee, deposit, owner_share, status, renter_name, renter_area, decline_reason, created_at, " +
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
    .in("status", ["requested", "accepted", "paid", "handed_over"])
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
