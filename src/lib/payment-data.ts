import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Rental } from "./rental-data";

export type PaymentStatus = "submitted" | "confirmed" | "rejected";

export type Payment = {
  id: string;
  rental_id: string;
  payer_id: string;
  payee_id: string | null;
  kind: "rental_payment" | "deposit_refund" | "owner_payout";
  amount: number;
  fee_part: number;
  deposit_part: number;
  reference: string;
  status: PaymentStatus;
  note: string | null;
  created_at: string;
  checked_at: string | null;
};

export type PaymentWithRental = Payment & {
  rental: Pick<Rental, "id" | "days" | "fee" | "deposit" | "owner_share" | "renter_name" | "renter_area" | "status"> & {
    book: { id: string; title: string } | null;
  } | null;
};

const COLUMNS = "id, rental_id, payer_id, payee_id, kind, amount, fee_part, deposit_part, reference, status, note, created_at, checked_at";
const WITH_RENTAL =
  `${COLUMNS}, rental:rentals!payments_rental_id_fkey(id, days, fee, deposit, owner_share, renter_name, renter_area, status, ` +
  "book:books!rentals_book_id_fkey(id, title))";

/** The latest rental payment for each of these rentals (what the reader last sent in). */
export async function getLatestPayments(rentalIds: string[]): Promise<Map<string, Payment>> {
  const latest = new Map<string, Payment>();
  if (rentalIds.length === 0) return latest;
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select(COLUMNS)
    .in("rental_id", rentalIds)
    .eq("kind", "rental_payment")
    .order("created_at", { ascending: false });
  for (const p of (data ?? []) as Payment[]) if (!latest.has(p.rental_id)) latest.set(p.rental_id, p);
  return latest;
}

/** Every payment of one rental (the reader's payment, the refund and the payout), oldest first. */
export async function getRentalPayments(rentalId: string): Promise<Payment[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("payments").select(COLUMNS).eq("rental_id", rentalId).order("created_at", { ascending: true });
  return (data ?? []) as Payment[];
}

/** Payments waiting for an admin to check, oldest first. Admins only (RLS). */
export async function getPaymentsToCheck(): Promise<PaymentWithRental[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("payments").select(WITH_RENTAL).eq("status", "submitted").order("created_at", { ascending: true });
  return (data ?? []) as unknown as PaymentWithRental[];
}

/** Every checked payment, newest first, for the payment record. Admins only (RLS). */
export async function getPaymentRecord(limit = 100): Promise<PaymentWithRental[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select(WITH_RENTAL)
    .neq("status", "submitted")
    .order("checked_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as PaymentWithRental[];
}

export async function countPaymentsToCheck(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "submitted");
  return count ?? 0;
}

/** Totals of confirmed payments: money received, split into fees and deposits, and what owners are owed. */
export function paymentTotals(payments: PaymentWithRental[]) {
  const confirmed = payments.filter((p) => p.kind === "rental_payment" && p.status === "confirmed");
  const sum = (f: (p: PaymentWithRental) => number) => confirmed.reduce((total, p) => total + f(p), 0);
  const fees = sum((p) => p.fee_part);
  const ownersShare = sum((p) => p.rental?.owner_share ?? 0);
  const sent = (kind: Payment["kind"]) =>
    payments.filter((p) => p.kind === kind && p.status === "confirmed").reduce((total, p) => total + p.amount, 0);
  return { refunds: sent("deposit_refund"), payouts: sent("owner_payout"), received: sum((p) => p.amount), fees, deposits: sum((p) => p.deposit_part), ownersShare, platformShare: fees - ownersShare };
}
