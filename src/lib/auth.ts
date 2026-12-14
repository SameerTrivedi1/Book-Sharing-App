import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  area: string | null;
  phone: string | null;
  language: "en" | "hi";
  is_admin: boolean;
  clean_returns: number;
  upi_id: string | null;
};

/** The logged-in visitor, or null. Reads cookies, so call it inside <Suspense>. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

/** The logged-in visitor's profile, or null when nobody is logged in. */
export async function getCurrentProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, area, phone, language, is_admin, clean_returns, upi_id")
    .eq("id", auth.user.id)
    .single();
  if (!data) return null;
  return { ...data, email: auth.user.email ?? "" } as Profile;
}
