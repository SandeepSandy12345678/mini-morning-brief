import cors from "cors";
import express, { type Express } from "express";
import { z } from "zod";
import { buildBrief, formatBriefDate } from "./brief/engine.js";
import type { BriefResponse } from "./brief/types.js";
import type { MarketDataRepository } from "./db/repository.js";
import { isValidCalendarDate } from "./importer/validator.js";
import { AppError, asyncHandler, errorHandler } from "./middleware/errorHandler.js";

const symbolSchema = z
  .string()
  .trim()
  .min(1, "Symbol is required.")
  .max(20, "Symbol must be at most 20 characters.")
  .transform((value) => value.toUpperCase())
  .refine((value) => /^[A-Z0-9._-]+$/.test(value), {
    message: "Symbol may contain only letters, numbers, '.', '_' or '-'.",
  });

const watchlistBodySchema = z.object({
  symbol: symbolSchema,
});

const dateQuerySchema = z
  .string()
  .trim()
  .refine(isValidCalendarDate, {
    message: "Date must be a valid calendar date in YYYY-MM-DD format.",
  });

export interface AppOptions {
  corsOrigin?: string;
}

function buildCorsOriginMatcher(corsOrigin?: string) {
  const configured = (corsOrigin ?? process.env.CORS_ORIGIN ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void
  ) => {
    if (!origin || configured.includes("*") || configured.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} is not allowed by CORS policy.`));
  };
}

export function createApp(
  repository: MarketDataRepository,
  options: AppOptions = {}
): Express {
  const app = express();

  app.use(cors({ origin: buildCorsOriginMatcher(options.corsOrigin) }));
  app.use(express.json());

  app.get(
    "/health",
    asyncHandler(async (_req, res) => {
      await repository.ping();
      res.json({ status: "ok", database: "ok" });
    })
  );

  app.get(
    "/instruments",
    asyncHandler(async (_req, res) => {
      const [instruments, latestDate] = await Promise.all([
        repository.listInstruments(),
        repository.getLatestDate(),
      ]);
      res.json({ instruments, latestDate });
    })
  );

  app.get(
    "/watchlist",
    asyncHandler(async (_req, res) => {
      const items = await repository.listWatchlist();
      res.json({ items });
    })
  );

  app.post(
    "/watchlist",
    asyncHandler(async (req, res) => {
      const parsed = watchlistBodySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid request body.",
          parsed.error.issues
        );
      }

      const { symbol } = parsed.data;
      const instrument = await repository.findInstrument(symbol);
      if (!instrument) {
        throw new AppError(
          404,
          "UNKNOWN_SYMBOL",
          `Instrument '${symbol}' was not found.`
        );
      }

      const result = await repository.addToWatchlist(symbol);
      if (!result.created) {
        throw new AppError(
          409,
          "ALREADY_IN_WATCHLIST",
          `${symbol} is already on your watchlist.`
        );
      }

      res.status(201).json({ item: result.item });
    })
  );

  app.delete(
    "/watchlist/:symbol",
    asyncHandler(async (req, res) => {
      const parsed = symbolSchema.safeParse(req.params.symbol);
      if (!parsed.success) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          parsed.error.issues[0]?.message ?? "Invalid symbol."
        );
      }

      const symbol = parsed.data;
      const removed = await repository.removeFromWatchlist(symbol);
      if (!removed) {
        throw new AppError(
          404,
          "NOT_IN_WATCHLIST",
          `${symbol} is not currently on your watchlist.`
        );
      }

      res.json({ removed: true, symbol });
    })
  );

  app.get(
    "/brief",
    asyncHandler(async (req, res) => {
      const availableDates = await repository.getAvailableDates();
      const latestDate = availableDates[0];

      if (!latestDate) {
        throw new AppError(
          404,
          "NO_MARKET_DATA",
          "No market data has been imported yet."
        );
      }

      let briefDate = latestDate;
      const rawDate = req.query.date;
      if (rawDate !== undefined) {
        if (typeof rawDate !== "string") {
          throw new AppError(
            400,
            "INVALID_DATE",
            "Query parameter 'date' must be a single YYYY-MM-DD value."
          );
        }

        const parsedDate = dateQuerySchema.safeParse(rawDate);
        if (!parsedDate.success) {
          throw new AppError(
            400,
            "INVALID_DATE",
            parsedDate.error.issues[0]?.message ?? "Invalid date."
          );
        }

        briefDate = parsedDate.data;
        const exists = await repository.hasDataOnDate(briefDate);
        if (!exists) {
          throw new AppError(
            404,
            "NO_DATA_FOR_DATE",
            `No market data found for ${formatBriefDate(briefDate)} (${briefDate}).`,
            { requestedDate: briefDate, latestDate }
          );
        }
      }

      const watchlist = await repository.listWatchlist();
      const symbols = watchlist.map((item) => item.symbol);
      const pricesBySymbol = await repository.getPricesUpToDate(symbols, briefDate);

      const { items, sectors, counts } = buildBrief(
        watchlist,
        pricesBySymbol,
        briefDate
      );

      const payload: BriefResponse = {
        date: briefDate,
        displayDate: formatBriefDate(briefDate),
        latestDate,
        availableDates,
        counts,
        sectors,
        items,
      };

      res.json(payload);
    })
  );

  app.use((req, _res, next) => {
    next(
      new AppError(404, "NOT_FOUND", `Route ${req.method} ${req.path} not found.`)
    );
  });

  app.use(errorHandler);

  return app;
}
