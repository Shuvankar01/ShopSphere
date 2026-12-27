import { describe, it, expect } from "vitest";
import { num, numOrNull } from "./normalize";

describe("normalize", () => {
  describe("num", () => {
    it("converts a numeric string to a number", () => {
      expect(num("49.99")).toBe(49.99);
    });

    it("converts a number to a number", () => {
      expect(num(49.99)).toBe(49.99);
    });

    it("returns undefined for null", () => {
      expect(num(null)).toBeUndefined();
    });

    it("returns undefined for undefined", () => {
      expect(num(undefined)).toBeUndefined();
    });

    it("returns undefined for empty string", () => {
      expect(num("")).toBeUndefined();
    });

    it("returns NaN for non-numeric string", () => {
      expect(Number.isNaN(num("abc"))).toBe(true);
    });
  });

  describe("numOrNull", () => {
    it("converts a numeric string to a number", () => {
      expect(numOrNull("49.99")).toBe(49.99);
    });

    it("returns null for null", () => {
      expect(numOrNull(null)).toBeNull();
    });

    it("returns null for undefined", () => {
      expect(numOrNull(undefined)).toBeNull();
    });

    it("returns null for empty string", () => {
      expect(numOrNull("")).toBeNull();
    });
  });
});
