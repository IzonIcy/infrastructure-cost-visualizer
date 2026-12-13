// The inference worksheet panel: reading its seven inputs, writing them back,
// and turning the cost math into the two cards and a verdict.
//
// Element references live in the map this file owns, so app.js does not carry
// them. The display currency changes while the page is open, so it arrives as
// an argument instead of being read from app.js's module state. Loaded as a
// classic script before app.js; the guard keeps the file importable by node,
// where the panel does not exist.
const inferenceEls =
  typeof document === "undefined"
    ? {}
    : {
        gpuRate: document.getElementById("inferenceGpuRate"),
        gpuCount: document.getElementById("inferenceGpuCount"),
        hours: document.getElementById("inferenceHours"),
        inputTokens: document.getElementById("inferenceInputTokens"),
        outputTokens: document.getElementById("inferenceOutputTokens"),
        inputPrice: document.getElementById("inferenceInputPrice"),
        outputPrice: document.getElementById("inferenceOutputPrice"),
        hostedCost: document.getElementById("inferenceHostedCost"),
        selfHostedCost: document.getElementById("inferenceSelfHostedCost"),
        breakEven: document.getElementById("inferenceBreakEven"),
        verdict: document.getElementById("inferenceVerdict"),
      };

const inferenceInputs = [
  inferenceEls.gpuRate,
  inferenceEls.gpuCount,
  inferenceEls.hours,
  inferenceEls.inputTokens,
  inferenceEls.outputTokens,
  inferenceEls.inputPrice,
  inferenceEls.outputPrice,
];

function bindInferenceInputs(handler) {
  inferenceInputs.forEach((input) => input.addEventListener("input", handler));
}

// Display-currency values for export, matching the ledger rows. An unknown
// field exports empty rather than as an invented zero.
function getDisplayInferenceFromUi(currency) {
  const inference = readInferenceFromUi(currency);
  const display = (amount) =>
    amount === null ? null : fromBaseCurrency(amount, currency);
  return {
    ...inference,
    currency,
    gpuHourlyRate: display(inference.gpuHourlyRate),
    hostedInputPricePerMillion: display(inference.hostedInputPricePerMillion),
    hostedOutputPricePerMillion: display(inference.hostedOutputPricePerMillion),
  };
}

function applyInferenceSection(section, currency) {
  const sectionCurrency = CALC_EXCHANGE_RATES[section.currency.toUpperCase()]
    ? section.currency.toUpperCase()
    : currency;
  const amount = (field) => calcInferenceAmount(section[field]);
  const money = (field) => {
    const parsed = amount(field);
    return parsed === null
      ? null
      : calcConvertCurrency(parsed, sectionCurrency, CALC_BASE_CURRENCY);
  };

  setInferenceInputs(
    {
      gpuHourlyRate: money("gpuHourlyRate"),
      gpuCount: amount("gpuCount"),
      gpuHoursPerMonth: amount("gpuHoursPerMonth"),
      inputTokensPerMonth: amount("inputTokensPerMonth"),
      outputTokensPerMonth: amount("outputTokensPerMonth"),
      hostedInputPricePerMillion: money("hostedInputPricePerMillion"),
      hostedOutputPricePerMillion: money("hostedOutputPricePerMillion"),
    },
    currency,
  );
}

// Money in the inference block is stored in base currency, the way ledger
// prices are, so a currency switch converts the inputs and not just the cells.
// A blank or negative field stays unknown (null) instead of becoming zero: a
// cleared hosted price would otherwise read as free inference and hand back a
// confident verdict from a price nobody entered.
function readInferenceFromUi(currency) {
  const amount = (element) => {
    const parsed = calcInferenceAmount(element.value);
    return parsed === null || parsed < 0 ? null : parsed;
  };
  const count = (element, max) => {
    const parsed = amount(element);
    return parsed === null ? null : calcClamp(Math.round(parsed), 0, max);
  };
  const money = (element) => {
    const parsed = amount(element);
    return parsed === null
      ? null
      : toBaseCurrency(calcClamp(parsed, 0, 1_000_000), currency);
  };

  return {
    gpuHourlyRate: money(inferenceEls.gpuRate),
    gpuCount: count(inferenceEls.gpuCount, 1_000_000),
    gpuHoursPerMonth: count(inferenceEls.hours, 744),
    inputTokensPerMonth: count(inferenceEls.inputTokens, 1_000_000_000_000),
    outputTokensPerMonth: count(inferenceEls.outputTokens, 1_000_000_000_000),
    hostedInputPricePerMillion: money(inferenceEls.inputPrice),
    hostedOutputPricePerMillion: money(inferenceEls.outputPrice),
  };
}

// Saved scenarios, share links and localStorage can arrive without an
// inference block or with a field missing, so each one falls back on its own.
function inferenceWithDefaults(inference) {
  return Object.fromEntries(
    Object.entries(CALC_INFERENCE_DEFAULTS).map(([key, fallback]) => [
      key,
      Number.isFinite(inference?.[key]) ? inference[key] : fallback,
    ]),
  );
}

function setInferenceInputs(inference, currency) {
  const values = inferenceWithDefaults(inference);
  inferenceEls.gpuRate.value = formatDisplayPrice(
    values.gpuHourlyRate,
    currency,
  );
  inferenceEls.gpuCount.value = calcFormatInputNumber(values.gpuCount, 0);
  inferenceEls.hours.value = calcFormatInputNumber(values.gpuHoursPerMonth, 0);
  inferenceEls.inputTokens.value = formatTokenCount(
    Math.round(values.inputTokensPerMonth),
  );
  inferenceEls.outputTokens.value = formatTokenCount(
    Math.round(values.outputTokensPerMonth),
  );
  inferenceEls.inputPrice.value = formatDisplayPrice(
    values.hostedInputPricePerMillion,
    currency,
  );
  inferenceEls.outputPrice.value = formatDisplayPrice(
    values.hostedOutputPricePerMillion,
    currency,
  );
}

function inferenceVerdictText(summary, inference, currency) {
  if (summary.cheaperSide === null) {
    return "Fill in the GPU rate and both hosted prices to compare the two sides.";
  }

  const volume = formatTokenVolume(
    inference.inputTokensPerMonth + inference.outputTokensPerMonth,
  );

  if (summary.cheaperSide === INFERENCE_SIDE.TIE) {
    return `Both sides cost ${formatInferenceMoney(summary.hostedCost, currency)} a month at ${volume} tokens.`;
  }

  const hostedWins = summary.cheaperSide === INFERENCE_SIDE.HOSTED;
  const winner = hostedWins ? "Hosted inference" : "Self-hosting";
  const gap = formatInferenceMoney(
    Math.abs(summary.hostedCost - summary.selfHostedCost),
    currency,
  );
  const flip = summary.breakEven
    ? `, and the two meet at ${formatTokenVolume(summary.breakEven.tokensPerMonth)} tokens a month`
    : "";

  return `${winner} wins at ${volume} tokens a month, ${gap} cheaper than the other side${flip}.`;
}

function renderInference(currency) {
  const inference = readInferenceFromUi(currency);
  const summary = calcInferenceSummary(inference);

  inferenceEls.hostedCost.textContent = formatInferenceMoney(
    summary.hostedCost,
    currency,
  );
  inferenceEls.selfHostedCost.textContent = formatInferenceMoney(
    summary.selfHostedCost,
    currency,
  );
  inferenceEls.breakEven.textContent = summary.breakEven
    ? `${formatTokenVolume(summary.breakEven.tokensPerMonth)} tokens`
    : "-";
  inferenceEls.verdict.textContent = inferenceVerdictText(
    summary,
    inference,
    currency,
  );

  inferenceEls.hostedCost
    .closest(".metric-card")
    .classList.toggle(
      "metric-under",
      summary.cheaperSide === INFERENCE_SIDE.HOSTED,
    );
  inferenceEls.selfHostedCost
    .closest(".metric-card")
    .classList.toggle(
      "metric-under",
      summary.cheaperSide === INFERENCE_SIDE.SELF_HOSTED,
    );
}

// Loaded as a classic script in the browser, required by tests in node.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    bindInferenceInputs,
    getDisplayInferenceFromUi,
    applyInferenceSection,
    readInferenceFromUi,
    inferenceWithDefaults,
    setInferenceInputs,
    inferenceVerdictText,
    renderInference,
  };
}
