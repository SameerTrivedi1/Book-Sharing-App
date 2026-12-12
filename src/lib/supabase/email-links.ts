import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * A Supabase connection used only to send sign-up and password-reset emails.
 *
 * Why a separate one: the normal connection uses a "PKCE" login link, which only
 * works in the same browser the person signed up in. People often open emails in
 * the Gmail app instead, so those links failed. This connection asks Supabase for
 * the classic kind of link, which works in any browser or app. The link lands on
 * /[lang]/auth-finish, which completes the login in the browser.
 */
export function createEmailLinkClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false } },
  );
}
