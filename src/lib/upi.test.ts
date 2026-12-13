import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeReference, rentalCode, upiConfig, upiPayLink } from "./upi";

afterEach(() => vi.unstubAllEnvs());

describe("upiConfig", () => {
  it("reads the UPI ID and name", () => {
    vi.stubEnv("UPI_ID", " sam@okaxis ");
    vi.stubEnv("UPI_NAME", "BookShare Kanpur");
    expect(upiConfig()).toEqual({ id: "sam@okaxis", name: "BookShare Kanpur" });
  });
  it("is null until a valid UPI ID is set", () => {
    vi.stubEnv("UPI_ID", "");
    expect(upiConfig()).toBeNull();
    vi.stubEnv("UPI_ID", "not a upi id");
    expect(upiConfig()).toBeNull();
  });
});

describe("upiPayLink", () => {
  it("fills in the payee, amount in rupees and a note", () => {
    expect(upiPayLink({ id: "sam@okaxis", name: "BookShare Kanpur" }, 599, "Rental AB12CD34")).toBe(
      "upi://pay?pa=sam%40okaxis&pn=BookShare%20Kanpur&am=599.00&cu=INR&tn=Rental%20AB12CD34",
    );
  });
});

describe("normalizeReference", () => {
  it("accepts 12 digits, with or without spaces", () => {
    expect(normalizeReference("4123 5678 9012")).toBe("412356789012");
  });
  it("refuses anything else", () => {
    expect(normalizeReference("12345")).toBeNull();
    expect(normalizeReference("41235678901A")).toBeNull();
    expect(normalizeReference("4123567890123")).toBeNull();
  });
});

it("makes a short rental code", () => {
  expect(rentalCode("6e24ac52-b837-45bd-a872-658aca619147")).toBe("6E24AC52");
});
