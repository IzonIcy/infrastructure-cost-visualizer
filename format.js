/**
 * Display formatting for the worksheet.
 *
 * Pure: values in, display strings out, with the currency passed in rather
 * than read from module state. Lives outside app.js so the exact text the
 * page shows is unit-tested without a DOM. Dual-environment like calc.js:
 * loaded as a classic script by index.html, imported by vitest.
 */

const MODEL_LABELS = {
  "on-demand": "On-Demand",
  reserved: "Reserved",
  spot: "Spot",
};

function formatCurrency(amount, currency) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatRoundTo(value, decimals = 2) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function formatTokenCount(tokens) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    tokens,
  );
}

// Read-only cells get the compact form: 1.75B is easier to compare than
// 1,752,000,000. The inputs keep every digit so they stay editable.
function formatTokenVolume(tokens) {
  if (!Number.isFinite(tokens) || tokens < 0) return "-";
  if (tokens >= 1e9) return `${formatRoundTo(tokens / 1e9, 2)}B`;
  if (tokens >= 1e6) return `${formatRoundTo(tokens / 1e6, 1)}M`;
  if (tokens >= 1e3) return `${formatRoundTo(tokens / 1e3, 1)}K`;
  return String(Math.round(tokens));
}

function formatDateLabel(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Editable price cells are display-currency amounts in a plain decimal the
// number input accepts. Four decimals only below 1, where 0.11 and 0.12 are
// different rows.
function formatDisplayPrice(usdPrice, currency) {
  const displayPrice = calcConvertCurrency(
    usdPrice,
    CALC_BASE_CURRENCY,
    currency,
  );
  const decimals = displayPrice !== 0 && Math.abs(displayPrice) < 1 ? 4 : 2;
  return calcFormatInputNumber(
    formatRoundTo(displayPrice, decimals),
    decimals,
  );
}

function formatInferenceMoney(amount, currency) {
  if (amount === null) return "-";
  return formatCurrency(
    calcConvertCurrency(amount, CALC_BASE_CURRENCY, currency),
    currency,
  );
}

function formatModelLabel(model) {
  return MODEL_LABELS[model] ?? "Other";
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    MODEL_LABELS,
    formatCurrency,
    formatRoundTo,
    formatTokenCount,
    formatTokenVolume,
    formatDateLabel,
    formatDisplayPrice,
    formatInferenceMoney,
    formatModelLabel,
  };
}
