/**
 * Reads what Supabase puts after the "#" when someone opens an email link:
 * either login tokens, or an error (for example an expired link).
 */
export type EmailLinkResult =
  | { ok: true; accessToken: string; refreshToken: string; type: string }
  | { ok: false; reason: "linkExpired" | "generic" };

export function readEmailLinkHash(hash: string): EmailLinkResult {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const errorCode = params.get("error_code") ?? params.get("error");
  if (errorCode) {
    return { ok: false, reason: /expired|invalid|access_denied/.test(errorCode) ? "linkExpired" : "generic" };
  }
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token");
  if (!accessToken || !refreshToken) return { ok: false, reason: "linkExpired" };
  return { ok: true, accessToken, refreshToken, type: params.get("type") ?? "signup" };
}
