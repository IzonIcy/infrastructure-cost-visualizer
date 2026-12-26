import { afterEach, describe, expect, it } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

// The store module is ESM and imported dynamically so the test can run without a DOM.
const { createScenarioStore } = await import("../server/scenarios/store.js");

const tempDirs = [];

function makeStore() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scen-"));
  tempDirs.push(tmp);
  return createScenarioStore({ repoRoot: tmp });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("scenario store write serialization", () => {
  it("persists concurrent creates without losing any of them", async () => {
    const store = makeStore();

    // Fire 20 concurrent creates. With interleaved read-modify-writes the
    // last writer used to clobber everyone else's item.
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.create({ name: `scenario-${i}`, rows: [] })
      ),
    );

    const items = await store.list();
    expect(items).toHaveLength(20);
    const names = new Set(items.map((item) => item.name));
    expect(names.size).toBe(20);
  });

  it("keeps the write queue alive after a failing mutation", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scen-"));
    tempDirs.push(tmp);
    const store = createScenarioStore({ repoRoot: tmp });
    const dbPath = path.join(tmp, "data", "scenarios.json");
    fs.mkdirSync(dbPath, { recursive: true });

    await expect(store.create({ name: "fails", rows: [] })).rejects.toThrow();

    fs.rmSync(dbPath, { recursive: true, force: true });
    const item = await store.create({ name: "after-failure", rows: [] });
    expect(item.name).toBe("after-failure");
  });
});
