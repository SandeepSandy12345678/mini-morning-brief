import { parse } from "csv-parse/sync";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPool } from "../db/pool.js";
import { type RawCsvRow, validateCsvRows } from "./validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CSV_PATH = path.resolve(__dirname, "../../../../data/sample-data.csv");

interface CliOptions {
  csvPath: string;
  dryRun: boolean;
  seedWatchlistIfEmpty: boolean;
}

function parseArgs(argv: string[]): CliOptions {
  let csvPath = process.env.CSV_PATH || DEFAULT_CSV_PATH;
  let dryRun = false;
  let seedWatchlistIfEmpty = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--csv" && argv[i + 1]) {
      csvPath = path.resolve(process.cwd(), argv[i + 1]!);
      i += 1;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--seed-watchlist-if-empty") {
      seedWatchlistIfEmpty = true;
    }
  }

  return { csvPath, dryRun, seedWatchlistIfEmpty };
}

export async function loadCsvFile(csvPath: string): Promise<RawCsvRow[]> {
  const content = await fs.readFile(csvPath, "utf-8");
  return parse(content, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    trim: false,
  }) as RawCsvRow[];
}

export async function runImport(options: CliOptions): Promise<void> {
  console.log(`Reading CSV: ${options.csvPath}`);
  const rawRows = await loadCsvFile(options.csvPath);
  const report = validateCsvRows(rawRows);

  for (const skipped of report.skippedRows) {
    console.warn(
      `[SKIP ${skipped.kind.toUpperCase()}] line ${skipped.lineNumber} (${skipped.symbol || "?"} ${skipped.tradeDate || "?"}): ${skipped.reason}`
    );
  }

  const invalidCount = report.skippedRows.filter((r) => r.kind === "invalid").length;
  const duplicateCount = report.skippedRows.filter((r) => r.kind === "duplicate").length;

  console.log(
    `Validated ${report.totalRead} rows -> ${report.validRows.length} valid unique, ${invalidCount} invalid skipped, ${duplicateCount} duplicate skipped.`
  );

  if (options.dryRun) {
    console.log("Dry run enabled; skipping database writes.");
    return;
  }

  const pool = createPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const instruments = new Map<string, { name: string; sector: string }>();
    for (const row of report.validRows) {
      instruments.set(row.symbol, { name: row.name, sector: row.sector });
    }

    for (const [symbol, meta] of instruments.entries()) {
      await client.query(
        `INSERT INTO instruments (symbol, name, sector)
         VALUES ($1, $2, $3)
         ON CONFLICT (symbol)
         DO UPDATE SET name = EXCLUDED.name, sector = EXCLUDED.sector`,
        [symbol, meta.name, meta.sector]
      );
    }

    let insertedPrices = 0;
    let existingPrices = 0;

    for (const row of report.validRows) {
      const result = await client.query(
        `INSERT INTO daily_prices (symbol, trade_date, open, high, low, close, volume)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (symbol, trade_date) DO NOTHING`,
        [row.symbol, row.tradeDate, row.open, row.high, row.low, row.close, row.volume]
      );

      if (result.rowCount === 1) {
        insertedPrices += 1;
      } else {
        existingPrices += 1;
      }
    }

    let seededWatchlist = 0;
    if (options.seedWatchlistIfEmpty) {
      const { rows } = await client.query<{ count: string }>(
        "SELECT COUNT(*)::text AS count FROM watchlist"
      );
      if (Number(rows[0]?.count ?? "0") === 0) {
        for (const symbol of [...instruments.keys()].sort()) {
          const seeded = await client.query(
            `INSERT INTO watchlist (symbol) VALUES ($1) ON CONFLICT (symbol) DO NOTHING`,
            [symbol]
          );
          if (seeded.rowCount === 1) seededWatchlist += 1;
        }
      }
    }

    await client.query("COMMIT");

    console.log(
      `Import complete: ${instruments.size} instruments synced, ${insertedPrices} price rows inserted, ${existingPrices} already existed.`
    );
    if (options.seedWatchlistIfEmpty) {
      console.log(
        seededWatchlist > 0
          ? `Seeded empty watchlist with ${seededWatchlist} instruments.`
          : "Watchlist already populated; left unchanged."
      );
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const options = parseArgs(process.argv.slice(2));
  runImport(options).catch((error: unknown) => {
    console.error("Import failed:", error);
    process.exit(1);
  });
}
