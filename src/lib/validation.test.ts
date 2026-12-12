import { describe, expect, it } from "vitest";
import {
  authErrorKey,
  checkEmail,
  checkName,
  checkPassword,
  checkProfile,
  normalizePhone,
  safeNextPath,
} from "./validation";

describe("sign-up checks", () => {
  it("needs a name of at most 80 characters", () => {
    expect(checkName("  ")).toBe("nameRequired");
    expect(checkName("a".repeat(81))).toBe("nameTooLong");
    expect(checkName("Sam")).toBeUndefined();
  });
  it("needs a valid email", () => {
    expect(checkEmail("sam")).toBe("emailInvalid");
    expect(checkEmail("sam@example")).toBe("emailInvalid");
    expect(checkEmail("sam@example.com")).toBeUndefined();
  });
  it("needs a password of 8 or more characters", () => {
    expect(checkPassword("1234567")).toBe("passwordShort");
    expect(checkPassword("12345678")).toBeUndefined();
  });
});

describe("normalizePhone", () => {
  it.each([
    ["9876543210", "9876543210"],
    ["98765 43210", "9876543210"],
    ["+91 98765-43210", "9876543210"],
    ["919876543210", "9876543210"],
    ["09876543210", "9876543210"],
  ])("accepts %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });
  it.each(["12345", "5876543210", "98765432100", "abcdefghij"])("rejects %s", (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
});

describe("checkProfile", () => {
  it("cleans up good input", () => {
    expect(
      checkProfile({ fullName: "  Sam T ", area: "kakadeo", phone: "+91 98765 43210", language: "hi" }),
    ).toEqual({
      ok: true,
      value: { full_name: "Sam T", area: "kakadeo", phone: "9876543210", language: "hi" },
    });
  });
  it("allows an empty area and phone", () => {
    const result = checkProfile({ fullName: "Sam", area: "", phone: "", language: "en" });
    expect(result).toEqual({
      ok: true,
      value: { full_name: "Sam", area: null, phone: null, language: "en" },
    });
  });
  it("reports every problem at once", () => {
    expect(checkProfile({ fullName: "", area: "mumbai", phone: "123", language: "en" })).toEqual({
      ok: false,
      errors: { fullName: "nameRequired", area: "areaInvalid", phone: "phoneInvalid" },
    });
  });
  it("falls back to English for an unknown language", () => {
    const result = checkProfile({ fullName: "Sam", area: "", phone: "", language: "fr" });
    expect(result.ok && result.value.language).toBe("en");
  });
});

describe("authErrorKey", () => {
  it("maps Supabase errors to our messages", () => {
    expect(authErrorKey({ code: "invalid_credentials" })).toBe("badLogin");
    expect(authErrorKey({ code: "user_already_exists" })).toBe("emailTaken");
    expect(authErrorKey({ code: "otp_expired" })).toBe("linkExpired");
    expect(authErrorKey({ status: 429 })).toBe("tooMany");
    expect(authErrorKey({ message: "??" })).toBe("generic");
  });
});

describe("safeNextPath", () => {
  it("keeps our own pages", () => {
    expect(safeNextPath("/hi/profile", "/en")).toBe("/hi/profile");
  });
  it("refuses other websites", () => {
    expect(safeNextPath("https://evil.example", "/en")).toBe("/en");
    expect(safeNextPath("//evil.example", "/en")).toBe("/en");
    expect(safeNextPath("/\\evil.example", "/en")).toBe("/en");
    expect(safeNextPath(null, "/en")).toBe("/en");
  });
});
