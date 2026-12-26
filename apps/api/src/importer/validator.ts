export interface RawCsvRow {
  date?: string;
  symbol?: string;
  name?: string;
  sector?: string;
  open?: string;
  high?: string;
  low?: string;
  close?: string;
  volume?: string;
}

export interface ValidatedPriceRow {
  lineNumber: number;
  tradeDate: string;
  symbol: string;
  name: string;
  sector: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface SkippedRow {
  lineNumber: number;
  reason: string;
  kind: "invalid" | "duplicate";
  symbol: string;
  tradeDate: string;
  raw: RawCsvRow;
}

export interface ValidationReport {
  totalRead: number;
  validRows: ValidatedPriceRow[];
  skippedRows: SkippedRow[];
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const SYMBOL_PATTERN = /^[A-Z0-9._-]+$/;
const INTEGER_PATTERN = /^-?\d+$/;

export function isValidCalendarDate(value: string): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

function parsePositivePrice(raw: string | undefined, field: string, issues: string[]): number | null {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") {
    issues.push(`missing ${field}`);
    return null;
  }

  const num = Number(trimmed);
  if (!Number.isFinite(num)) {
    issues.push(`invalid ${field} (${trimmed})`);
    return null;
  }

  if (num <= 0) {
    issues.push(`non-positive ${field} (${trimmed})`);
    return null;
  }

  return Number(num.toFixed(2));
}

function parseVolume(raw: string | undefined, issues: string[]): number | null {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") {
    issues.push("missing volume");
    return null;
  }

  if (!INTEGER_PATTERN.test(trimmed)) {
    issues.push(`invalid volume (${trimmed})`);
    return null;
  }

  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num < 0) {
    issues.push(`negative or out-of-range volume (${trimmed})`);
    return null;
  }

  return num;
}

export function validateRow(
  raw: RawCsvRow,
  lineNumber: number
): { ok: true; row: ValidatedPriceRow } | { ok: false; issues: string[] } {
  const issues: string[] = [];

  const tradeDate = (raw.date ?? "").trim();
  if (!tradeDate) {
    issues.push("missing date");
  } else if (!isValidCalendarDate(tradeDate)) {
    issues.push(`invalid date (${tradeDate})`);
  }

  const symbol = (raw.symbol ?? "").trim().toUpperCase();
  if (!symbol) {
    issues.push("missing symbol");
  } else if (!SYMBOL_PATTERN.test(symbol)) {
    issues.push(`invalid symbol (${symbol})`);
  }

  const name = (raw.name ?? "").trim();
  if (!name) {
    issues.push("missing name");
  }

  const sector = (raw.sector ?? "").trim();
  if (!sector) {
    issues.push("missing sector");
  }

  const open = parsePositivePrice(raw.open, "open", issues);
  const high = parsePositivePrice(raw.high, "high", issues);
  const low = parsePositivePrice(raw.low, "low", issues);
  const close = parsePositivePrice(raw.close, "close", issues);
  const volume = parseVolume(raw.volume, issues);

  if (high !== null && low !== null && high < low) {
    issues.push(`high (${high}) is below low (${low})`);
  }
  if (high !== null && low !== null && high >= low) {
    if (open !== null && (open < low || open > high)) {
      issues.push(`open (${open}) is outside [${low}, ${high}]`);
    }
    if (close !== null && (close < low || close > high)) {
      issues.push(`close (${close}) is outside [${low}, ${high}]`);
    }
  }

  if (
    issues.length > 0 ||
    open === null ||
    high === null ||
    low === null ||
    close === null ||
    volume === null
  ) {
    return { ok: false, issues };
  }

  return {
    ok: true,
    row: {
      lineNumber,
      tradeDate,
      symbol,
      name,
      sector,
      open,
      high,
      low,
      close,
      volume,
    },
  };
}

export function validateCsvRows(rawRows: RawCsvRow[]): ValidationReport {
  const validRows: ValidatedPriceRow[] = [];
  const skippedRows: SkippedRow[] = [];
  const seenKeys = new Set<string>();

  rawRows.forEach((raw, index) => {
    // Line 1 is the CSV header row.
    const lineNumber = index + 2;
    const result = validateRow(raw, lineNumber);

    if (!result.ok) {
      skippedRows.push({
        lineNumber,
        kind: "invalid",
        reason: result.issues.join("; "),
        symbol: (raw.symbol ?? "").trim().toUpperCase(),
        tradeDate: (raw.date ?? "").trim(),
        raw,
      });
      return;
    }

    const key = `${result.row.symbol}|${result.row.tradeDate}`;
    if (seenKeys.has(key)) {
      skippedRows.push({
        lineNumber,
        kind: "duplicate",
        reason: `duplicate entry for (${result.row.symbol}, ${result.row.tradeDate})`,
        symbol: result.row.symbol,
        tradeDate: result.row.tradeDate,
        raw,
      });
      return;
    }

    seenKeys.add(key);
    validRows.push(result.row);
  });

  return {
    totalRead: rawRows.length,
    validRows,
    skippedRows,
  };
}
