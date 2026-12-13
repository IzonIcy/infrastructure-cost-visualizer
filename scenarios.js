// Scenario save and load against the optional Node backend. Loaded as a
// classic script before app.js; the worksheet operations it needs arrive as
// arguments, so this file never reaches into app.js's element map or state.

function isServedOverHttp() {
  return (
    window.location.protocol === "http:" ||
    window.location.protocol === "https:"
  );
}

async function apiFetch(path, options) {
  if (!isServedOverHttp()) {
    throw new Error("Run the app with `npm run dev` to use save and load.");
  }

  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
  });

  let body;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    throw new Error(body?.error || `Request failed (${response.status})`);
  }

  return body;
}

async function saveScenarioToServer({ button, buildPayload, setStatus }) {
  button.disabled = true;
  try {
    const payload = buildPayload();
    const response = await apiFetch("/api/scenarios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setStatus(
      `Saved "${response?.item?.name || payload.name}" to the local server.`,
      "success",
    );
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Save failed.", "error");
  } finally {
    button.disabled = false;
  }
}

async function loadScenarioFromServer({ button, setStatus, applyScenario }) {
  button.disabled = true;
  try {
    const list = await apiFetch("/api/scenarios");
    const items = Array.isArray(list?.items) ? list.items : [];

    if (!items.length) {
      setStatus(
        "No saved scenarios are available on the local server yet.",
        "error",
      );
      return;
    }

    const visibleItems = items.slice(0, 20);
    const choices = visibleItems
      .map((item, index) => {
        const updated = formatDateLabel(item.updatedAt || item.createdAt);
        return `${index + 1}. ${item.name}${updated ? ` (${updated})` : ""}`;
      })
      .join("\n");

    const response = window.prompt(
      `Choose a saved scenario:\n\n${choices}\n\nEnter 1-${visibleItems.length}:`,
    );

    if (response === null) return;

    const choice = Number(response);
    if (
      !Number.isFinite(choice) ||
      choice < 1 ||
      choice > visibleItems.length
    ) {
      throw new Error("Enter a valid scenario number.");
    }

    const selected = visibleItems[choice - 1];
    const detail = await apiFetch(
      `/api/scenarios/${encodeURIComponent(selected.id)}`,
    );
    const scenario = detail?.item;

    if (!scenario) {
      throw new Error("That saved scenario could not be loaded.");
    }

    applyScenario({
      scenarioName: scenario.name,
      monthlyBudget: scenario.monthlyBudget,
      growthRate: scenario.growthRate,
      currency: scenario.currency,
      rows: scenario.rows,
      inference: scenario.inference,
    });

    setStatus(`Loaded "${scenario.name}" from the local server.`, "success");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "Load failed.", "error");
  } finally {
    button.disabled = false;
  }
}

// Loaded as a classic script in the browser, required by tests in node.
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    isServedOverHttp,
    apiFetch,
    saveScenarioToServer,
    loadScenarioFromServer,
  };
}
