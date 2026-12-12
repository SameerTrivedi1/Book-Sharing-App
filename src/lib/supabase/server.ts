import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";

/** A Supabase connection for server code, logged in as the visitor (via their cookies). */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase reads the clock when it starts; tell Next.js this happens per visitor.
  await io();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Pages can't set cookies; the proxy refreshes the login instead.
          }
        },
      },
    },
  );
}
