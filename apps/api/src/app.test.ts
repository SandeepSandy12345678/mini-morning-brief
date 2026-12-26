import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import type { DailyPriceRecord, InstrumentRecord } from "./brief/types.js";
import type {
  InstrumentSummary,
  MarketDataRepository,
  WatchlistEntry,
} from "./db/repository.js";

function createInMemoryRepository(): MarketDataRepository {
  const instruments: InstrumentRecord[] = [
    { symbol: "ALPHAENG", name: "Alpha Engineering Ltd", sector: "Capital Goods" },
    { symbol: "HORIZONAUTO", name: "Horizon Auto Ltd", sector: "Auto" },
  ];

  const watchlist = new Map<string, WatchlistEntry>([
    [
      "ALPHAENG",
      {
        symbol: "ALPHAENG",
        name: "Alpha Engineering Ltd",
        sector: "Capital Goods",
        addedAt: "2026-12-17T08:00:00.000Z",
      },
    ],
  ]);

  const dates = Array.from({ length: 21 }, (_, idx) => {
    const day = String(idx + 1).padStart(2, "0");
    return `2026-11-${day}`;
  });

  const alphaPrices: DailyPriceRecord[] = dates.map((tradeDate, idx) => ({
    symbol: "ALPHAENG",
    tradeDate,
    open: 1000,
    high: 1020,
    low: 990,
    close: idx === 20 ? 1040 : 1000,
    volume: idx === 20 ? 250_000 : 100_000,
  }));

  const horizonPrices: DailyPriceRecord[] = dates.slice(10).map((tradeDate) => ({
    symbol: "HORIZONAUTO",
    tradeDate,
    open: 500,
    high: 510,
    low: 495,
    close: 502,
    volume: 50_000,
  }));

  const allPrices = new Map<string, DailyPriceRecord[]>([
    ["ALPHAENG", alphaPrices],
    ["HORIZONAUTO", horizonPrices],
  ]);

  return {
    async ping() {
      return;
    },
    async listInstruments(): Promise<InstrumentSummary[]> {
      return instruments.map((inst) => {
        const series = allPrices.get(inst.symbol) ?? [];
        const latest = series[series.length - 1];
        return {
          ...inst,
          tradingDays: series.length,
          latestDate: latest?.tradeDate ?? null,
          latestClose: latest?.close ?? null,
          inWatchlist: watchlist.has(inst.symbol),
        };
      });
    },
    async findInstrument(symbol: string) {
      return instruments.find((i) => i.symbol === symbol) ?? null;
    },
    async listWatchlist() {
      return [...watchlist.values()].sort((a, b) => a.symbol.localeCompare(b.symbol));
    },
    async addToWatchlist(symbol: string) {
      const existing = watchlist.get(symbol);
      if (existing) {
        return { created: false, item: existing };
      }
      const inst = instruments.find((i) => i.symbol === symbol)!;
      const entry: WatchlistEntry = {
        ...inst,
        addedAt: "2026-12-17T09:00:00.000Z",
      };
      watchlist.set(symbol, entry);
      return { created: true, item: entry };
    },
    async removeFromWatchlist(symbol: string) {
      return watchlist.delete(symbol);
    },
    async getAvailableDates() {
      return [...dates].reverse();
    },
    async getLatestDate() {
      return dates[dates.length - 1] ?? null;
    },
    async hasDataOnDate(date: string) {
      return dates.includes(date);
    },
    async getPricesUpToDate(symbols: string[], date: string) {
      const result = new Map<string, DailyPriceRecord[]>();
      for (const symbol of symbols) {
        const series = (allPrices.get(symbol) ?? []).filter(
          (row) => row.tradeDate <= date
        );
        result.set(symbol, series);
      }
      return result;
    },
  };
}

describe("Mini Morning Brief API", () => {
  it("returns health and instruments list", async () => {
    const app = createApp(createInMemoryRepository());

    const health = await request(app).get("/health");
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: "ok", database: "ok" });

    const instruments = await request(app).get("/instruments");
    expect(instruments.status).toBe(200);
    expect(instruments.body.instruments).toHaveLength(2);
    expect(instruments.body.latestDate).toBe("2026-11-21");
  });

  it("manages watchlist with validation, unknown symbol, duplicate, and removal handling", async () => {
    const app = createApp(createInMemoryRepository());

    const badBody = await request(app).post("/watchlist").send({ symbol: "" });
    expect(badBody.status).toBe(400);
    expect(badBody.body.code).toBe("VALIDATION_ERROR");

    const unknown = await request(app)
      .post("/watchlist")
      .send({ symbol: "DOESNOTEXIST" });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe("UNKNOWN_SYMBOL");

    const added = await request(app)
      .post("/watchlist")
      .send({ symbol: "horizonauto" });
    expect(added.status).toBe(201);
    expect(added.body.item.symbol).toBe("HORIZONAUTO");

    const duplicate = await request(app)
      .post("/watchlist")
      .send({ symbol: "HORIZONAUTO" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("ALREADY_IN_WATCHLIST");

    const removed = await request(app).delete("/watchlist/HORIZONAUTO");
    expect(removed.status).toBe(200);
    expect(removed.body).toEqual({ removed: true, symbol: "HORIZONAUTO" });

    const missingDelete = await request(app).delete("/watchlist/HORIZONAUTO");
    expect(missingDelete.status).toBe(404);
    expect(missingDelete.body.code).toBe("NOT_IN_WATCHLIST");
  });

  it("returns the calculated brief for the latest date and validates date queries", async () => {
    const app = createApp(createInMemoryRepository());

    const brief = await request(app).get("/brief");
    expect(brief.status).toBe(200);
    expect(brief.body.date).toBe("2026-11-21");
    expect(brief.body.displayDate).toBe("21 Nov 2026");
    expect(brief.body.items).toHaveLength(1);
    expect(brief.body.items[0].symbol).toBe("ALPHAENG");
    expect(brief.body.items[0].dayChangePct).toBe(4);
    expect(brief.body.items[0].volumeRatio).toBe(2.5);
    expect(brief.body.items[0].flags.map((f: { code: string }) => f.code)).toEqual([
      "notable_move",
      "volume_spike",
      "new_20d_high",
    ]);

    const invalidDate = await request(app).get("/brief?date=2026-13-01");
    expect(invalidDate.status).toBe(400);
    expect(invalidDate.body.code).toBe("INVALID_DATE");

    const noDataDate = await request(app).get("/brief?date=2026-12-25");
    expect(noDataDate.status).toBe(404);
    expect(noDataDate.body.code).toBe("NO_DATA_FOR_DATE");
  });
});
