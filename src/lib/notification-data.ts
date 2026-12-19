import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Notification = {
  id: string;
  rental_id: string | null;
  kind: string;
  read_at: string | null;
  created_at: string;
  rental: { id: string; book: { title: string } | null } | null;
};

/** The person's latest notifications, newest first. */
export async function getNotifications(userId: string, limit = 50): Promise<Notification[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, rental_id, kind, read_at, created_at, rental:rentals!notifications_rental_id_fkey(id, book:books!rentals_book_id_fkey(title))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as Notification[];
}

export async function countUnread(userId: string): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);
  return count ?? 0;
}

/** Where a notification takes the person. */
export function notificationHref(lang: string, n: Pick<Notification, "kind" | "rental_id">): string {
  if (!n.rental_id) return `/${lang}/profile`;
  if (n.kind === "new_request" || n.kind === "cancelled") return `/${lang}/requests`;
  if (n.kind === "accepted" || n.kind === "payment_rejected") return `/${lang}/rentals/${n.rental_id}/pay`;
  if (n.kind === "declined") return `/${lang}/rentals`;
  return `/${lang}/rentals/${n.rental_id}`;
}
