import { describe, expect, it } from "vitest";
import {
  CSV_LEDGER_FIELDS,
  csvEncodeInferenceSection,
  csvEncodeLedger,
  csvEscape,
  csvIsInferenceRow,
  csvParseInferenceSection,
  csvParseLedger,
  parseCsvContent,
} from "../csv.js";

describe("csvEscape", () => {
  it("passes plain values through", () => {
    expect(csvEscape("compute")).toBe("compute");
    expect(csvEscape(42)).toBe("42");
    expect(csvEscape(null)).toBe("");
  });

  it("quotes values containing commas, quotes, or newlines", () => {
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape("line\nbreak")).toBe('"line\nbreak"');
  });

  it("neutralizes spreadsheet formula injection", () => {
    // Import a CSV whose service name is a formula, export it again, and the
    // recipient's spreadsheet evaluates it. =cmd|... variants are the
    // documented escalation path, so the leading character is defused.
    for (const payload of ["=1+1", "+1+1", "-1+1", "@SUM(A1)", "=cmd|'/c calc'!A0"]) {
      expect(csvEscape(payload)).toBe(`'${payload}`);
    }
  });

  it("only prefixes a leading sigil, not inner or negative numbers", () => {
    expect(csvEscape("a=b")).toBe("a=b");
    expect(csvEscape("cost=high")).toBe("cost=high");
    // A bare negative number is data, not a formula.
    expect(csvEscape(-42)).toBe("-42");
    expect(csvEscape("-")).toBe("'-");
  });

  it("still quotes an escaped formula that also contains a comma", () => {
    expect(csvEscape("=1,2")).toBe(`"'=1,2"`);
  });
});

describe("parseCsvContent", () => {
  it("parses simple rows and skips blank lines", () => {
    const rows = parseCsvContent("a,b,c\n1,2,3\n\n");
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ]);
  });

  it("handles CRLF line endings", () => {
    expect(parseCsvContent("x,y\r\n1,2\r\n")).toEqual([
      ["x", "y"],
      ["1", "2"],
    ]);
  });

  it("supports quoted fields with commas, escaped quotes, and newlines", () => {
    const rows = parseCsvContent('name,notes\n"Widget, large","said ""ok"""\n"multi\nline",z');
    expect(rows).toEqual([
      ["name", "notes"],
      ["Widget, large", 'said "ok"'],
      ["multi\nline", "z"],
    ]);
  });

  it("throws on unterminated quotes instead of silently truncating", () => {
    expect(() => parseCsvContent('a,"unterminated')).toThrow(/unterminated/i);
  });

  it("treats a lone trailing field without newline as a row", () => {
    expect(parseCsvContent("solo")).toEqual([["solo"]]);
  });

  it("returns no rows for empty input", () => {
    expect(parseCsvContent("")).toEqual([]);
  });
});

describe("inference CSV block", () => {
  const inference = {
    currency: "USD",
    gpuHourlyRate: 4,
    gpuCount: 2,
    gpuHoursPerMonth: 730,
    inputTokensPerMonth: 40_000_000,
    outputTokensPerMonth: 8_000_000,
    hostedInputPricePerMillion: 2.5,
    hostedOutputPricePerMillion: 10,
  };

  it("round-trips through the parser", () => {
    const parsed = parseCsvContent(csvEncodeInferenceSection(inference).join("\n"));
    expect(csvParseInferenceSection(parsed)).toEqual(
      Object.fromEntries(
        Object.entries(inference).map(([key, value]) => [key, String(value)]),
      ),
    );
  });

  it("marks its own rows so they are not imported as services", () => {
    expect(csvIsInferenceRow(["#inference", "USD"])).toBe(true);
    expect(csvIsInferenceRow(["#Inference", "USD"])).toBe(true);
    expect(csvIsInferenceRow(["Compute Node", "Compute"])).toBe(false);
    expect(csvIsInferenceRow([])).toBe(false);
  });

  it("reports no block for a ledger-only file", () => {
    const ledger = parseCsvContent("service,category,model,qty,units,price,discount,currency");
    expect(csvParseInferenceSection(ledger.slice(1))).toBeNull();
  });

  it("keeps an unknown value empty instead of writing a zero", () => {
    const rows = csvEncodeInferenceSection({ ...inference, hostedOutputPricePerMillion: null });
    expect(rows[1].endsWith(",")).toBe(true);
    expect(csvParseInferenceSection(parseCsvContent(rows.join("\n"))).hostedOutputPricePerMillion).toBe("");
  });
});

describe("ledger CSV", () => {
  const ledger = [
    {
      service: "API",
      category: "Compute",
      model: "on-demand",
      qty: 2,
      units: 730,
      price: 0.11,
      discount: 0,
    },
    {
      service: "Warehouse, large",
      category: "Database",
      model: "reserved",
      qty: 1,
      units: 730,
      price: 1.25,
      discount: 5,
    },
  ];

  it("round-trips through encode and parse", () => {
    const { rows, inference } = csvParseLedger(
      csvEncodeLedger(ledger, "EUR").join("\n"),
    );

    expect(rows).toEqual([
      {
        service: "API",
        category: "Compute",
        model: "on-demand",
        qty: "2",
        units: "730",
        price: "0.11",
        discount: "0",
        currency: "EUR",
      },
      {
        service: "Warehouse, large",
        category: "Database",
        model: "reserved",
        qty: "1",
        units: "730",
        price: "1.25",
        discount: "5",
        currency: "EUR",
      },
    ]);
    expect(inference).toBeNull();
  });

  it("writes the columns in the documented order", () => {
    const [header] = csvEncodeLedger(ledger, "USD");
    expect(header).toBe(`${CSV_LEDGER_FIELDS.join(",")},currency`);
  });

  it("returns the inference block with the ledger rows", () => {
    const content = [
      ...csvEncodeLedger(ledger.slice(0, 1), "USD"),
      ...csvEncodeInferenceSection({ currency: "USD", gpuCount: 2 }),
    ].join("\n");
    const { rows, inference } = csvParseLedger(content);
    expect(rows).toHaveLength(1);
    expect(inference.currency).toBe("USD");
    expect(inference.gpuCount).toBe("2");
  });

  it("leaves the currency empty when the column is absent", () => {
    const content = [
      "service,category,model,qty,units,price,discount",
      "API,Compute,on-demand,2,730,0.11,0",
    ].join("\n");
    expect(csvParseLedger(content).rows[0].currency).toBe("");
  });

  it("rejects a file with missing columns, naming them", () => {
    expect(() => csvParseLedger("service,category\nAPI,Compute")).toThrow(
      /Missing required columns: model, qty, units, price, discount\./,
    );
  });

  it("rejects an empty file and a header with no rows", () => {
    expect(() => csvParseLedger("")).toThrow(/empty or missing row data/i);
    expect(() => csvParseLedger(CSV_LEDGER_FIELDS.join(","))).toThrow(
      /empty or missing row data/i,
    );
  });
});
