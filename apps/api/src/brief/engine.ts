import type {
  BriefFlag,
  BriefItem,
  DailyPriceRecord,
  FlagLevel,
  InstrumentRecord,
  SectorSummaryItem,
} from "./types.js";

const REQUIRED_TRADING_DAYS = 21; // 1 brief date + 20 previous trading days
const LOOKBACK_DAYS = 20;

const FLAG_PRIORITY: Record<FlagLevel | "none", number> = {
  critical: 3,
  caution: 2,
  info: 1,
  none: 0,
};

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatInr(amount: number): string {
  return `₹${inrFormatter.format(amount)}`;
}

export function formatBriefDate(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day || month < 1 || month > 12) {
    return isoDate;
  }
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}

export function evaluateFlags(
  dayChangePct: number,
  volumeRatio: number | null,
  close: number,
  high20d: number,
  low20d: number
): BriefFlag[] {
  const flags: BriefFlag[] = [];
  const absMove = Math.abs(dayChangePct);
  const moveDirection = dayChangePct >= 0 ? "up" : "down";

  if (absMove >= 5) {
    flags.push({
      code: "large_move",
      label: "Large move",
      level: "critical",
      detail: `${moveDirection} ${absMove.toFixed(2)}% on the day`,
    });
  } else if (absMove >= 2) {
    flags.push({
      code: "notable_move",
      label: "Notable move",
      level: "caution",
      detail: `${moveDirection} ${absMove.toFixed(2)}% on the day`,
    });
  }

  if (volumeRatio !== null && volumeRatio >= 2.0) {
    flags.push({
      code: "volume_spike",
      label: "Volume spike",
      level: "caution",
      detail: `${volumeRatio.toFixed(1)}× 20-day average volume`,
    });
  }

  if (close > high20d) {
    flags.push({
      code: "new_20d_high",
      label: "New 20-day high",
      level: "info",
      detail: `closed above prior 20-day high of ${formatInr(high20d)}`,
    });
  }

  if (close < low20d) {
    flags.push({
      code: "new_20d_low",
      label: "New 20-day low",
      level: "info",
      detail: `closed below prior 20-day low of ${formatInr(low20d)}`,
    });
  }

  return flags;
}

export function getHighestFlagLevel(flags: BriefFlag[]): FlagLevel | "none" {
  let highest: FlagLevel | "none" = "none";
  for (const flag of flags) {
    if (FLAG_PRIORITY[flag.level] > FLAG_PRIORITY[highest]) {
      highest = flag.level;
    }
  }
  return highest;
}

export function buildFactualSentence(
  symbol: string,
  close: number,
  dayChangePct: number,
  volumeRatio: number | null
): string {
  const formattedClose = formatInr(close);
  const roundedMove = Math.abs(dayChangePct).toFixed(2);

  let moveClause: string;
  if (roundedMove === "0.00") {
    moveClause = "flat";
  } else if (dayChangePct > 0) {
    moveClause = `up ${roundedMove}%`;
  } else {
    moveClause = `down ${roundedMove}%`;
  }

  if (volumeRatio === null) {
    return `${symbol} closed at ${formattedClose}, ${moveClause}, with no prior 20-day volume baseline.`;
  }

  return `${symbol} closed at ${formattedClose}, ${moveClause}, on ${volumeRatio.toFixed(1)} times its 20-day average volume.`;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function buildBriefItem(
  instrument: InstrumentRecord,
  allRows: DailyPriceRecord[],
  briefDate: string
): BriefItem {
  const historyUpToDate = allRows
    .filter((row) => row.tradeDate <= briefDate)
    .sort((a, b) => a.tradeDate.localeCompare(b.tradeDate));

  const current = historyUpToDate[historyUpToDate.length - 1];

  if (!current || current.tradeDate !== briefDate) {
    return {
      symbol: instrument.symbol,
      name: instrument.name,
      sector: instrument.sector,
      status: "not_traded",
      statusLabel: "No data for date",
      historyDays: historyUpToDate.length,
      previousClose: null,
      close: null,
      dayChangePct: null,
      volume: null,
      avgVolume20d: null,
      volumeRatio: null,
      high20d: null,
      low20d: null,
      flags: [],
      highestFlagLevel: "none",
      sentence: `${instrument.symbol} has no trading data recorded on ${formatBriefDate(briefDate)}.`,
    };
  }

  if (historyUpToDate.length < REQUIRED_TRADING_DAYS) {
    return {
      symbol: instrument.symbol,
      name: instrument.name,
      sector: instrument.sector,
      status: "insufficient_history",
      statusLabel: "Not enough history",
      historyDays: historyUpToDate.length,
      previousClose: null,
      close: roundTo(current.close, 2),
      dayChangePct: null,
      volume: current.volume,
      avgVolume20d: null,
      volumeRatio: null,
      high20d: null,
      low20d: null,
      flags: [],
      highestFlagLevel: "none",
      sentence: `${instrument.symbol} closed at ${formatInr(current.close)}, with ${historyUpToDate.length} trading days of history (${REQUIRED_TRADING_DAYS} needed for flags).`,
    };
  }

  const previous20 = historyUpToDate.slice(
    historyUpToDate.length - REQUIRED_TRADING_DAYS,
    historyUpToDate.length - 1
  );
  const previousDay = previous20[LOOKBACK_DAYS - 1]!;

  const dayChangePctRaw =
    ((current.close - previousDay.close) / previousDay.close) * 100;
  const totalVolume20d = previous20.reduce((sum, row) => sum + row.volume, 0);
  const avgVolume20dRaw = totalVolume20d / LOOKBACK_DAYS;
  const volumeRatioRaw =
    avgVolume20dRaw > 0 ? current.volume / avgVolume20dRaw : null;

  // Per spec: 20-day high / low uses the closing prices of the previous 20 trading days.
  const priorCloses = previous20.map((row) => row.close);
  const high20dRaw = Math.max(...priorCloses);
  const low20dRaw = Math.min(...priorCloses);

  const flags = evaluateFlags(
    dayChangePctRaw,
    volumeRatioRaw,
    current.close,
    high20dRaw,
    low20dRaw
  );
  const highestFlagLevel = getHighestFlagLevel(flags);

  return {
    symbol: instrument.symbol,
    name: instrument.name,
    sector: instrument.sector,
    status: "ok",
    statusLabel: null,
    historyDays: historyUpToDate.length,
    previousClose: roundTo(previousDay.close, 2),
    close: roundTo(current.close, 2),
    dayChangePct: roundTo(dayChangePctRaw, 2),
    volume: current.volume,
    avgVolume20d: Math.round(avgVolume20dRaw),
    volumeRatio: volumeRatioRaw === null ? null : roundTo(volumeRatioRaw, 2),
    high20d: roundTo(high20dRaw, 2),
    low20d: roundTo(low20dRaw, 2),
    flags,
    highestFlagLevel,
    sentence: buildFactualSentence(
      instrument.symbol,
      current.close,
      dayChangePctRaw,
      volumeRatioRaw
    ),
  };
}

export function compareBriefItems(a: BriefItem, b: BriefItem): number {
  const priorityDiff =
    FLAG_PRIORITY[b.highestFlagLevel] - FLAG_PRIORITY[a.highestFlagLevel];
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  const absA = a.dayChangePct === null ? -1 : Math.abs(a.dayChangePct);
  const absB = b.dayChangePct === null ? -1 : Math.abs(b.dayChangePct);
  if (absB !== absA) {
    return absB - absA;
  }

  return a.symbol.localeCompare(b.symbol);
}

export function buildSectorSummary(items: BriefItem[]): SectorSummaryItem[] {
  const bySector = new Map<string, SectorSummaryItem>();

  for (const item of items) {
    let entry = bySector.get(item.sector);
    if (!entry) {
      entry = {
        sector: item.sector,
        up: 0,
        down: 0,
        flat: 0,
        insufficientHistory: 0,
        total: 0,
      };
      bySector.set(item.sector, entry);
    }

    entry.total += 1;

    if (item.status !== "ok" || item.dayChangePct === null) {
      entry.insufficientHistory += 1;
    } else if (item.dayChangePct > 0) {
      entry.up += 1;
    } else if (item.dayChangePct < 0) {
      entry.down += 1;
    } else {
      entry.flat += 1;
    }
  }

  return [...bySector.values()].sort((a, b) => a.sector.localeCompare(b.sector));
}

export function buildBrief(
  instruments: InstrumentRecord[],
  pricesBySymbol: Map<string, DailyPriceRecord[]>,
  briefDate: string
): {
  items: BriefItem[];
  sectors: SectorSummaryItem[];
  counts: {
    total: number;
    critical: number;
    caution: number;
    info: number;
    noFlags: number;
    insufficientHistory: number;
  };
} {
  const items = instruments
    .map((instrument) =>
      buildBriefItem(instrument, pricesBySymbol.get(instrument.symbol) ?? [], briefDate)
    )
    .sort(compareBriefItems);

  const counts = {
    total: items.length,
    critical: 0,
    caution: 0,
    info: 0,
    noFlags: 0,
    insufficientHistory: 0,
  };

  for (const item of items) {
    if (item.status === "insufficient_history") {
      counts.insufficientHistory += 1;
    } else if (item.highestFlagLevel === "critical") {
      counts.critical += 1;
    } else if (item.highestFlagLevel === "caution") {
      counts.caution += 1;
    } else if (item.highestFlagLevel === "info") {
      counts.info += 1;
    } else {
      counts.noFlags += 1;
    }
  }

  return {
    items,
    sectors: buildSectorSummary(items),
    counts,
  };
}
