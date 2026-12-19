import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Dispute = {
  id: string;
  rental_id: string;
  raised_by: string;
  reason: string;
  status: "open" | "resolved";
  decision: string | null;
  new_grade: string | null;
  created_at: string;
  resolved_at: string | null;
};

const COLUMNS = "id, rental_id, raised_by, reason, status, decision, new_grade, created_at, resolved_at";

/** Problem reports on one rental, oldest first. */
export async function getDisputes(rentalId: string): Promise<Dispute[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("disputes").select(COLUMNS).eq("rental_id", rentalId).order("created_at");
  return (data ?? []) as Dispute[];
}

export type DisputeWithRental = Dispute & {
  rental: { id: string; renter_id: string; owner_id: string; renter_name: string; book: { title: string } | null } | null;
};

/** Open problem reports, oldest first. Admins only (RLS). */
export async function getOpenDisputes(): Promise<DisputeWithRental[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("disputes")
    .select(`${COLUMNS}, rental:rentals!disputes_rental_id_fkey(id, renter_id, owner_id, renter_name, book:books!rentals_book_id_fkey(title))`)
    .eq("status", "open")
    .order("created_at");
  return (data ?? []) as unknown as DisputeWithRental[];
}

export async function countOpenDisputes(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("disputes").select("id", { count: "exact", head: true }).eq("status", "open");
  return count ?? 0;
}
