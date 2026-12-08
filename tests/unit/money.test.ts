import { describe, expect, it } from "vitest";
import { formatOre, parseKroner } from "@/lib/money";

describe("parseKroner (FR-015)", () => {
  it.each([
    ["1.234,56", 123456],
    ["26.050,00", 2605000],
    ["51.425,25", 5142525],
    ["26050", 2605000],
    ["26050,5", 2605050],
    ["0", 0],
    [" 7.225,00 ", 722500],
  ])("parses %j as %d øre", (input, expected) => {
    expect(parseKroner(input)).toBe(expected);
  });

  it.each(["1.234,567", "abc", "-5", "", "12,", ",50", "1.23,00", "1,234.56", "12 000"])(
    "rejects %j",
    (input) => {
      expect(parseKroner(input)).toBeNull();
    },
  );

  it("allows negative amounts only with allowNegative (cash difference, FR-036)", () => {
    expect(parseKroner("-70,00")).toBeNull();
    expect(parseKroner("-70,00", { allowNegative: true })).toBe(-7000);
  });
});

describe("formatOre", () => {
  it("formats øre the Danish way", () => {
    expect(formatOre(2605000)).toBe("26.050,00 kr.");
    expect(formatOre(2605000, { currency: false })).toBe("26.050,00");
    expect(formatOre(5)).toBe("0,05 kr.");
    expect(formatOre(-7000, { currency: false })).toBe("-70,00");
  });

  it("round-trips with parseKroner", () => {
    for (const ore of [0, 1, 99, 123456, 2605000, 9325025]) {
      expect(parseKroner(formatOre(ore, { currency: false }))).toBe(ore);
    }
  });

  it("rejects amounts that are not whole øre", () => {
    expect(() => formatOre(1.5)).toThrow(RangeError);
  });
});
