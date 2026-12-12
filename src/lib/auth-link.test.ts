import { describe, expect, it } from "vitest";
import { readEmailLinkHash } from "./auth-link";

describe("readEmailLinkHash", () => {
  it("reads the login tokens from a confirmation link", () => {
    expect(readEmailLinkHash("#access_token=a.b.c&expires_in=3600&refresh_token=r1&token_type=bearer&type=signup")).toEqual({
      ok: true, accessToken: "a.b.c", refreshToken: "r1", type: "signup",
    });
  });
  it("knows a password-reset link", () => {
    const r = readEmailLinkHash("#access_token=x&refresh_token=y&type=recovery");
    expect(r.ok && r.type).toBe("recovery");
  });
  it("explains an expired link", () => {
    expect(readEmailLinkHash("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid")).toEqual({
      ok: false, reason: "linkExpired",
    });
  });
  it("treats an empty or broken link as expired", () => {
    expect(readEmailLinkHash("")).toEqual({ ok: false, reason: "linkExpired" });
    expect(readEmailLinkHash("#access_token=only")).toEqual({ ok: false, reason: "linkExpired" });
  });
});
