// Share links and the saved-scenario comparison panel. Loaded as a classic
// script before app.js; the worksheet's rows, currency and status reporting
// arrive as arguments, so this file never reaches into app.js's state.

const compareEls =
  typeof document === "undefined"
    ? {}
    : {
        panel: document.getElementById("comparePanel"),
        summary: document.getElementById("compareSummary"),
        body: document.getElementById("compareBody"),
      };

// Reuse the Save payload rather than re-deriving it. This function used to
// pass the base currency while the DOM held display-currency amounts, so every
// non-USD link stored EUR figures labelled USD and came back short by the FX
// rate. The only difference from a saved scenario is the name field.
function currentShareState(buildPayload) {
  const { name, ...rest } = buildPayload();
  return { scenarioName: name, ...rest };
}

// Browsers disagree about a file:// origin — Chromium reports "file://" while
// Firefox reports the literal string "null" — so origin + pathname produced
// "null/Users/you/index.html#s=..." in some of them. Derive it from href
// instead, which is the same in every browser.
function buildShareUrl(hash) {
  if (isServedOverHttp()) {
    return `${window.location.origin}${window.location.pathname}${hash}`;
  }
  return `${window.location.href.split("#")[0]}${hash}`;
}

async function shareCurrentScenario({ buildPayload, setStatus }) {
  let url;
  try {
    url = buildShareUrl(encodeShareState(currentShareState(buildPayload)));
  } catch (error) {
    setStatus(
      `Could not encode this scenario (${error instanceof Error ? error.message : "unknown"}).`,
      "error",
    );
    return;
  }

  try {
    await navigator.clipboard.writeText(url);
    // A local path is not reachable by anyone else, so do not imply it is.
    setStatus(
      isServedOverHttp()
        ? "Shareable link copied to clipboard."
        : "Link copied, but it only opens for someone who already has this file at the same path. Export CSV to send the numbers instead.",
      "success",
    );
  } catch {
    setStatus(
      "This browser would not give the page clipboard access. Export CSV to share the numbers instead.",
      "error",
    );
  }
}

async function openComparison({ setStatus, getRows, getCurrency }) {
  if (!isServedOverHttp()) {
    setStatus("Comparing saved scenarios needs the backend (npm run dev).", "error");
    return;
  }

  let items;
  try {
    const response = await apiFetch("/api/scenarios");
    items = Array.isArray(response?.items) ? response.items : [];
  } catch (error) {
    setStatus(
      `Could not load scenarios (${error instanceof Error ? error.message : "unknown"}).`,
      "error",
    );
    return;
  }

  compareEls.panel.hidden = false;
  compareEls.body.innerHTML = "";
  compareEls.summary.textContent =
    items.length === 0
      ? "No saved scenarios found — save one with “Save Scenario” first."
      : "Pick a saved scenario to compare against the current sheet.";

  const existingSelect = document.getElementById("compareSelect");
  const existingRun = document.getElementById("compareRunBtn");
  if (existingSelect) existingSelect.remove();
  if (existingRun) existingRun.remove();

  if (items.length === 0) return;

  const select = document.createElement("select");
  select.id = "compareSelect";
  select.setAttribute("aria-label", "Saved scenario to compare against");
  for (const item of items) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name} (updated ${formatDateLabel(item.updatedAt)})`;
    select.appendChild(option);
  }
  select.style.marginRight = "8px";

  const runButton = document.createElement("button");
  runButton.id = "compareRunBtn";
  runButton.type = "button";
  runButton.className = "btn btn-primary";
  runButton.textContent = "Compare against selected";

  runButton.addEventListener("click", async () => {
    try {
      const detail = await apiFetch(
        `/api/scenarios/${encodeURIComponent(select.value)}`,
      );
      renderComparison({
        savedItem: detail?.item ?? null,
        setStatus,
        getRows,
        currency: getCurrency(),
      });
    } catch (error) {
      setStatus(
        `Could not load scenario (${error instanceof Error ? error.message : "unknown"}).`,
        "error",
      );
    }
  });

  compareEls.summary.after(select, runButton);
}

function renderComparison({ savedItem, setStatus, getRows, currency }) {
  if (!savedItem || !Array.isArray(savedItem.rows)) {
    setStatus("Selected scenario has no rows to compare.", "error");
    return;
  }

  const currentRows = getRows();
  // Saved scenarios store prices in base USD; treat them as such so the
  // comparison doesn't re-convert them as if they were display currency.
  const savedRows = normalizeLedgerRows(savedItem.rows, {
    skipCurrencyConversion: true,
  });
  const currentByService = calcAggregateByKey(currentRows, "service");
  const savedByService = calcAggregateByKey(savedRows, "service");

  const names = [
    ...new Set([...currentByService.keys(), ...savedByService.keys()]),
  ].sort();
  const fmt = (amount) =>
    formatCurrency(fromBaseCurrency(amount, currency), currency);

  compareEls.body.innerHTML = "";
  let totalDelta = 0;
  for (const service of names) {
    const currentCost = currentByService.get(service) ?? 0;
    const savedCost = savedByService.get(service) ?? 0;
    const delta = currentCost - savedCost;
    totalDelta += delta;

    // Service names come from the server/imported files — build cells via
    // textContent so they can't inject markup.
    const tr = document.createElement("tr");
    const cells = [
      { text: service },
      { text: fmt(currentCost) },
      { text: fmt(savedCost) },
      {
        text: `${delta >= 0 ? "+" : ""}${fmt(delta)}`,
        color: delta > 0 ? "#e05252" : delta < 0 ? "#1a7f37" : "inherit",
      },
    ];
    for (const cell of cells) {
      const td = document.createElement("td");
      td.textContent = cell.text;
      if (cell.color) td.style.color = cell.color;
      tr.appendChild(td);
    }
    compareEls.body.appendChild(tr);
  }

  compareEls.panel.hidden = false;
  compareEls.summary.textContent = `Current sheet vs “${savedItem.name ?? "saved scenario"}” — total Δ ${totalDelta >= 0 ? "+" : ""}${fmt(totalDelta)} per month.`;
}

// Loaded as a classic script in the browser, required by tests in node.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    currentShareState,
    buildShareUrl,
    shareCurrentScenario,
    openComparison,
    renderComparison,
  };
}
