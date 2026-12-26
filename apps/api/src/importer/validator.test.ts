import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCsvFile } from "./cli.js";
import { isValidCalendarDate, type RawCsvRow, validateCsvRows } from "./validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_CSV = path.resolve(__dirname, "../../../../data/sample-data.csv");

function baseRow(overrides: Partial<RawCsvRow> = {}): RawCsvRow {
  return {
    date: "2026-12-17",
    symbol: "alphaeng",
    name: "Alpha Engineering Ltd",
    sector: "Capital Goods",
    open: "1400.00",
    high: "1420.00",
    low: "1395.00",
    close: "1412.71",
    volume: "466000",
    ...overrides,
  };
}

describe("isValidCalendarDate", () => {
  it("accepts valid calendar dates and rejects impossible dates", () => {
    expect(isValidCalendarDate("2026-12-17")).toBe(true);
    expect(isValidCalendarDate("2024-02-29")).toBe(true);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2026-02-30")).toBe(false);
    expect(isValidCalendarDate("17-12-2026")).toBe(false);
    expect(isValidCalendarDate("")).toBe(false);
  });
});

describe("validateCsvRows", () => {
  it("normalizes symbol casing and accepts valid rows", () => {
    const report = validateCsvRows([baseRow()]);
    expect(report.validRows).toHaveLength(1);
    expect(report.skippedRows).toHaveLength(0);
    expect(report.validRows[0]?.symbol).toBe("ALPHAENG");
  });

  it("rejects missing volume, invalid dates, negative prices, and broken OHLC bounds", () => {
    const report = validateCsvRows([
      baseRow({ volume: "" }),
      baseRow({ date: "2026-13-01" }),
      baseRow({ close: "-5", high: "2090", low: "2110", open: "2100" }),
      baseRow({ open: "1450", high: "1420", low: "1395", close: "1410" }),
    ]);

    expect(report.validRows).toHaveLength(0);
    expect(report.skippedRows).toHaveLength(4);
    expect(report.skippedRows.every((r) => r.kind === "invalid")).toBe(true);
    expect(report.skippedRows[0]?.reason).toContain("missing volume");
    expect(report.skippedRows[1]?.reason).toContain("invalid date");
    expect(report.skippedRows[2]?.reason).toContain("non-positive close");
    expect(report.skippedRows[2]?.reason).toContain("high (2090) is below low (2110)");
    expect(report.skippedRows[3]?.reason).toContain("open (1450) is outside");
  });

  it("skips exact duplicates while keeping a valid row that follows a bad row for the same key", () => {
    const report = validateCsvRows([
      baseRow({ date: "2026-11-04", symbol: "ALPHAENG" }),
      baseRow({ date: "2026-11-04", symbol: "ALPHAENG" }),
      baseRow({ date: "2026-12-11", symbol: "BHARATCHEM", volume: "" }),
      baseRow({ date: "2026-12-11", symbol: "BHARATCHEM", volume: "447803" }),
    ]);

    expect(report.validRows).toHaveLength(2);
    expect(report.skippedRows).toHaveLength(2);
    expect(report.skippedRows[0]?.kind).toBe("duplicate");
    expect(report.skippedRows[1]?.kind).toBe("invalid");
  });

  it("handles the real sample-data.csv dataset cleanly (445 rows -> 441 valid, 3 invalid, 1 duplicate)", async () => {
    const rawRows = await loadCsvFile(SAMPLE_CSV);
    const report = validateCsvRows(rawRows);

    const invalid = report.skippedRows.filter((r) => r.kind === "invalid");
    const duplicates = report.skippedRows.filter((r) => r.kind === "duplicate");

    expect(report.totalRead).toBe(445);
    expect(report.validRows).toHaveLength(441);
    expect(invalid).toHaveLength(3);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0]?.symbol).toBe("ALPHAENG");
    expect(duplicates[0]?.tradeDate).toBe("2026-11-04");
  });
});
