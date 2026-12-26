import type { Pool } from "pg";
import type { DailyPriceRecord, InstrumentRecord } from "../brief/types.js";

export interface InstrumentSummary extends InstrumentRecord {
  tradingDays: number;
  latestDate: string | null;
  latestClose: number | null;
  inWatchlist: boolean;
}

export interface WatchlistEntry extends InstrumentRecord {
  addedAt: string;
}

export interface MarketDataRepository {
  ping(): Promise<void>;
  listInstruments(): Promise<InstrumentSummary[]>;
  findInstrument(symbol: string): Promise<InstrumentRecord | null>;
  listWatchlist(): Promise<WatchlistEntry[]>;
  addToWatchlist(symbol: string): Promise<{ created: boolean; item: WatchlistEntry }>;
  removeFromWatchlist(symbol: string): Promise<boolean>;
  getAvailableDates(): Promise<string[]>;
  getLatestDate(): Promise<string | null>;
  hasDataOnDate(date: string): Promise<boolean>;
  getPricesUpToDate(
    symbols: string[],
    date: string
  ): Promise<Map<string, DailyPriceRecord[]>>;
}

export class PostgresMarketDataRepository implements MarketDataRepository {
  constructor(private readonly pool: Pool) {}

  async ping(): Promise<void> {
    await this.pool.query("SELECT 1");
  }

  async listInstruments(): Promise<InstrumentSummary[]> {
    const { rows } = await this.pool.query<{
      symbol: string;
      name: string;
      sector: string;
      trading_days: string;
      latest_date: string | null;
      latest_close: string | null;
      in_watchlist: boolean;
    }>(`
      SELECT
        i.symbol,
        i.name,
        i.sector,
        COUNT(p.trade_date)::text AS trading_days,
        TO_CHAR(MAX(p.trade_date), 'YYYY-MM-DD') AS latest_date,
        (
          SELECT dp.close::text
          FROM daily_prices dp
          WHERE dp.symbol = i.symbol
          ORDER BY dp.trade_date DESC
          LIMIT 1
        ) AS latest_close,
        (w.symbol IS NOT NULL) AS in_watchlist
      FROM instruments i
      LEFT JOIN daily_prices p ON p.symbol = i.symbol
      LEFT JOIN watchlist w ON w.symbol = i.symbol
      GROUP BY i.symbol, i.name, i.sector, w.symbol
      ORDER BY i.symbol ASC
    `);

    return rows.map((row) => ({
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      tradingDays: Number(row.trading_days),
      latestDate: row.latest_date,
      latestClose: row.latest_close === null ? null : Number(row.latest_close),
      inWatchlist: row.in_watchlist,
    }));
  }

  async findInstrument(symbol: string): Promise<InstrumentRecord | null> {
    const { rows } = await this.pool.query<InstrumentRecord>(
      `SELECT symbol, name, sector FROM instruments WHERE symbol = $1`,
      [symbol]
    );
    return rows[0] ?? null;
  }

  async listWatchlist(): Promise<WatchlistEntry[]> {
    const { rows } = await this.pool.query<{
      symbol: string;
      name: string;
      sector: string;
      added_at: Date;
    }>(`
      SELECT i.symbol, i.name, i.sector, w.added_at
      FROM watchlist w
      INNER JOIN instruments i ON i.symbol = w.symbol
      ORDER BY i.symbol ASC
    `);

    return rows.map((row) => ({
      symbol: row.symbol,
      name: row.name,
      sector: row.sector,
      addedAt: row.added_at.toISOString(),
    }));
  }

  async addToWatchlist(
    symbol: string
  ): Promise<{ created: boolean; item: WatchlistEntry }> {
    const insertResult = await this.pool.query<{
      symbol: string;
      added_at: Date;
    }>(
      `INSERT INTO watchlist (symbol)
       VALUES ($1)
       ON CONFLICT (symbol) DO NOTHING
       RETURNING symbol, added_at`,
      [symbol]
    );

    const created = insertResult.rowCount === 1;

    const { rows } = await this.pool.query<{
      symbol: string;
      name: string;
      sector: string;
      added_at: Date;
    }>(
      `SELECT i.symbol, i.name, i.sector, w.added_at
       FROM watchlist w
       INNER JOIN instruments i ON i.symbol = w.symbol
       WHERE w.symbol = $1`,
      [symbol]
    );

    const row = rows[0]!;
    return {
      created,
      item: {
        symbol: row.symbol,
        name: row.name,
        sector: row.sector,
        addedAt: row.added_at.toISOString(),
      },
    };
  }

  async removeFromWatchlist(symbol: string): Promise<boolean> {
    const result = await this.pool.query(
      `DELETE FROM watchlist WHERE symbol = $1`,
      [symbol]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getAvailableDates(): Promise<string[]> {
    const { rows } = await this.pool.query<{ trade_date: string }>(`
      SELECT DISTINCT TO_CHAR(trade_date, 'YYYY-MM-DD') AS trade_date
      FROM daily_prices
      ORDER BY trade_date DESC
    `);
    return rows.map((row) => row.trade_date);
  }

  async getLatestDate(): Promise<string | null> {
    const { rows } = await this.pool.query<{ latest_date: string | null }>(`
      SELECT TO_CHAR(MAX(trade_date), 'YYYY-MM-DD') AS latest_date
      FROM daily_prices
    `);
    return rows[0]?.latest_date ?? null;
  }

  async hasDataOnDate(date: string): Promise<boolean> {
    const { rows } = await this.pool.query<{ exists: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM daily_prices WHERE trade_date = $1::date) AS exists`,
      [date]
    );
    return rows[0]?.exists === true;
  }

  async getPricesUpToDate(
    symbols: string[],
    date: string
  ): Promise<Map<string, DailyPriceRecord[]>> {
    const grouped = new Map<string, DailyPriceRecord[]>();
    if (symbols.length === 0) {
      return grouped;
    }

    // Fetch only the latest 21 trading days per symbol up to the brief date.
    const { rows } = await this.pool.query<{
      symbol: string;
      trade_date: string;
      open: string;
      high: string;
      low: string;
      close: string;
      volume: string;
    }>(
      `WITH ranked AS (
         SELECT
           symbol,
           TO_CHAR(trade_date, 'YYYY-MM-DD') AS trade_date,
           open::text,
           high::text,
           low::text,
           close::text,
           volume::text,
           ROW_NUMBER() OVER (PARTITION BY symbol ORDER BY trade_date DESC) AS rn
         FROM daily_prices
         WHERE symbol = ANY($1::text[])
           AND trade_date <= $2::date
       )
       SELECT symbol, trade_date, open, high, low, close, volume
       FROM ranked
       WHERE rn <= 21
       ORDER BY symbol ASC, trade_date ASC`,
      [symbols, date]
    );

    for (const row of rows) {
      let list = grouped.get(row.symbol);
      if (!list) {
        list = [];
        grouped.set(row.symbol, list);
      }
      list.push({
        symbol: row.symbol,
        tradeDate: row.trade_date,
        open: Number(row.open),
        high: Number(row.high),
        low: Number(row.low),
        close: Number(row.close),
        volume: Number(row.volume),
      });
    }

    return grouped;
  }
}
