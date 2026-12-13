import { describe, expect, it } from "vitest";
import {
  formatCurrency,
  formatDateLabel,
  formatDisplayPrice,
  formatInferenceMoney,
  formatModelLabel,
  formatRoundTo,
  formatTokenCount,
  formatTokenVolume,
} from "../format.js";

// Intl output depends on the host locale, so these tests assert the number
// and currency shape rather than an exact glyph order.
const MONEY_SHAPE = /(?:1[.,]234[.,]50|1 234,50)/;

describe("formatCurrency", () => {
  it("renders two decimals and a currency marker", () => {
    const formatted = formatCurrency(1234.5, "USD");
    expect(formatted).toMatch(MONEY_SHAPE);
    expect(formatted).toMatch(/[$]|USD/);
  });

  it("keeps the currency code the caller asked for", () => {
    expect(formatCurrency(10, "EUR")).toMatch(/€|EUR/);
    expect(formatCurrency(10, "GBP")).toMatch(/£|GBP/);
  });
});

describe("formatRoundTo", () => {
  it("rounds to the requested number of decimals", () => {
    expect(formatRoundTo(0.005, 2)).toBe(0.01);
    expect(formatRoundTo(1.2345, 2)).toBe(1.23);
    expect(formatRoundTo(1234.5, 0)).toBe(1235);
  });
});

describe("formatTokenCount", () => {
  it("groups digits for the editable token inputs", () => {
    expect(formatTokenCount(40_000_000)).toBe("40,000,000");
    expect(formatTokenCount(0)).toBe("0");
    expect(formatTokenCount(999)).toBe("999");
  });
});

describe("formatTokenVolume", () => {
  it("uses the compact form in read-only cells", () => {
    expect(formatTokenVolume(1_752_000_000)).toBe("1.75B");
    expect(formatTokenVolume(48_000_000)).toBe("48M");
    expect(formatTokenVolume(1500)).toBe("1.5K");
    expect(formatTokenVolume(730)).toBe("730");
  });

  it("prints a dash for a volume it cannot show", () => {
    expect(formatTokenVolume(-1)).toBe("-");
    expect(formatTokenVolume(Number.NaN)).toBe("-");
    expect(formatTokenVolume(Number.POSITIVE_INFINITY)).toBe("-");
  });
});

describe("formatDisplayPrice", () => {
  it("writes a plain decimal a number input accepts", () => {
    expect(formatDisplayPrice(0.11, "USD")).toBe("0.11");
    expect(formatDisplayPrice(4, "USD")).toBe("4");
    expect(formatDisplayPrice(0, "USD")).toBe("0");
  });

  it("keeps four decimals below 1 so small prices stay distinct", () => {
    expect(formatDisplayPrice(0.114, "USD")).toBe("0.114");
  });

  it("converts base-USD storage into the display currency", () => {
    // 4 USD × 0.92 is 3.68 EUR.
    expect(formatDisplayPrice(4, "EUR")).toBe("3.68");
  });
});

describe("formatInferenceMoney", () => {
  it("formats known amounts and dashes unknown ones", () => {
    expect(formatInferenceMoney(null, "USD")).toBe("-");
    expect(formatInferenceMoney(160, "USD")).toMatch(/160[.,]00/);
  });
});

describe("formatDateLabel", () => {
  it("formats a valid timestamp and ignores an unusable one", () => {
    expect(formatDateLabel("2026-12-09T10:00:00Z")).toContain("9");
    expect(formatDateLabel("")).toBe("");
    expect(formatDateLabel("not a date")).toBe("");
  });
});

describe("formatModelLabel", () => {
  it("names the three pricing models and falls back to Other", () => {
    expect(formatModelLabel("on-demand")).toBe("On-Demand");
    expect(formatModelLabel("reserved")).toBe("Reserved");
    expect(formatModelLabel("spot")).toBe("Spot");
    expect(formatModelLabel("quantum")).toBe("Other");
  });
});
