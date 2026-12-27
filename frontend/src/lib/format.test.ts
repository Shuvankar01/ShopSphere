import { describe, it, expect } from "vitest";
import { formatCurrency, discountPercent, formatDate } from "./format";

describe("formatCurrency", () => {
  it("formats a number as INR currency", () => {
    expect(formatCurrency(144900)).toContain("₹");
    expect(formatCurrency(144900)).toContain("1,44,900.00");
  });

  it("handles null and undefined", () => {
    expect(formatCurrency(null)).toContain("₹0.00");
    expect(formatCurrency(undefined)).toContain("₹0.00");
  });

  it("handles string numbers", () => {
    expect(formatCurrency("99.50")).toContain("99.50");
  });

  it("formats with minimum fraction digits", () => {
    expect(formatCurrency(10)).toContain("10.00");
  });
});

describe("discountPercent", () => {
  it("calculates discount percentage from MRP and selling price", () => {
    expect(discountPercent(80, 100)).toBe(20);
  });

  it("returns null when MRP is not above selling price", () => {
    expect(discountPercent(100, 100)).toBeNull();
    expect(discountPercent(100, 50)).toBeNull();
  });

  it("returns 100 when price is null (100% discount)", () => {
    expect(discountPercent(null, 100)).toBe(100);
  });

  it("returns null when MRP is not above selling price", () => {
    expect(discountPercent(100, 100)).toBeNull();
    expect(discountPercent(100, 50)).toBeNull();
  });

  it("returns null when price or MRP is missing/zero", () => {
    expect(discountPercent(80, null)).toBeNull();
    expect(discountPercent(undefined, undefined)).toBeNull();
    expect(discountPercent(80, 0)).toBeNull();
  });
});

describe("formatDate", () => {
  it("formats an ISO date string", () => {
    const result = formatDate("2026-11-09T10:30:00Z");
    expect(result).toContain("2026");
    expect(result).toContain("Nov");
    expect(result).toContain("9");
  });
});
