import { describe, expect, it } from "vitest";
import {
  buildBrief,
  buildBriefItem,
  buildFactualSentence,
  evaluateFlags,
  formatBriefDate,
  formatInr,
} from "./engine.js";
import type { DailyPriceRecord, InstrumentRecord } from "./types.js";

function makeSeries(
  symbol: string,
  closes: number[],
  volumes: number[],
  options?: { intradayHighOffset?: number; intradayLowOffset?: number; dates?: string[] }
): DailyPriceRecord[] {
  const highOffset = options?.intradayHighOffset ?? 2;
  const lowOffset = options?.intradayLowOffset ?? 2;

  return closes.map((close, index) => {
    const dayNumber = String(index + 1).padStart(2, "0");
    const tradeDate = options?.dates?.[index] ?? `2026-11-${dayNumber}`;
    return {
      symbol,
      tradeDate,
      open: close,
      high: close + highOffset,
      low: Math.max(1, close - lowOffset),
      close,
      volume: volumes[index] ?? 100_000,
    };
  });
}

function makeInstrument(
  symbol: string,
  sector = "Capital Goods",
  name = `${symbol} Ltd`
): InstrumentRecord {
  return { symbol, name, sector };
}

describe("brief engine formatting helpers", () => {
  it("formats INR values using Indian grouping and two decimals", () => {
    expect(formatInr(1412.71)).toBe("₹1,412.71");
    expect(formatInr(123456.5)).toBe("₹1,23,456.50");
  });

  it("formats ISO dates for display", () => {
    expect(formatBriefDate("2026-12-17")).toBe("17 Dec 2026");
    expect(formatBriefDate("2026-09-21")).toBe("21 Sep 2026");
  });
});

describe("evaluateFlags", () => {
  it("flags Large move (Critical) at >= 5% up or down and does not also emit Notable move", () => {
    const upFlags = evaluateFlags(5.0, 1.0, 105, 110, 95);
    expect(upFlags).toHaveLength(1);
    expect(upFlags[0]?.code).toBe("large_move");
    expect(upFlags[0]?.level).toBe("critical");

    const downFlags = evaluateFlags(-5.0, 1.0, 95, 110, 90);
    expect(downFlags).toHaveLength(1);
    expect(downFlags[0]?.code).toBe("large_move");
    expect(downFlags[0]?.level).toBe("critical");
  });

  it("flags Notable move (Caution) for moves in [2%, 5%) up or down", () => {
    const at2 = evaluateFlags(2.0, 1.2, 102, 105, 95);
    expect(at2).toHaveLength(1);
    expect(at2[0]?.code).toBe("notable_move");
    expect(at2[0]?.level).toBe("caution");

    const justBelow5 = evaluateFlags(-4.99, 1.0, 95, 105, 90);
    expect(justBelow5).toHaveLength(1);
    expect(justBelow5[0]?.code).toBe("notable_move");
    expect(justBelow5[0]?.level).toBe("caution");

    const below2 = evaluateFlags(1.99, 1.0, 102, 105, 95);
    expect(below2).toHaveLength(0);
  });

  it("flags Volume spike (Caution) at >= 2.0x average volume", () => {
    expect(evaluateFlags(0.5, 1.99, 100, 105, 95)).toHaveLength(0);
    const spiked = evaluateFlags(0.5, 2.0, 100, 105, 95);
    expect(spiked).toHaveLength(1);
    expect(spiked[0]?.code).toBe("volume_spike");
    expect(spiked[0]?.level).toBe("caution");
  });

  it("flags New 20-day high / low strictly beyond the prior 20-day close range", () => {
    expect(evaluateFlags(0.5, 1.0, 110, 110, 90)).toHaveLength(0);
    expect(evaluateFlags(-0.5, 1.0, 90, 110, 90)).toHaveLength(0);

    const highFlags = evaluateFlags(0.5, 1.0, 110.01, 110, 90);
    expect(highFlags[0]?.code).toBe("new_20d_high");
    expect(highFlags[0]?.level).toBe("info");

    const lowFlags = evaluateFlags(-0.5, 1.0, 89.99, 110, 90);
    expect(lowFlags[0]?.code).toBe("new_20d_low");
    expect(lowFlags[0]?.level).toBe("info");
  });

  it("supports multiple flags on the same stock", () => {
    const flags = evaluateFlags(3.2, 2.64, 1412.71, 1385.55, 1274.0);
    expect(flags.map((f) => f.code)).toEqual([
      "notable_move",
      "volume_spike",
      "new_20d_high",
    ]);
  });
});

describe("buildBriefItem calculations", () => {
  it("computes facts from the prior 20 trading days using closes (not intraday highs/lows)", () => {
    const priorCloses = Array.from({ length: 20 }, (_, i) => 100 + i); // 100..119
    const priorVolumes = Array.from({ length: 20 }, () => 100_000);
    const series = makeSeries(
      "ALPHAENG",
      [...priorCloses, 125],
      [...priorVolumes, 260_000],
      { intradayHighOffset: 50, intradayLowOffset: 30 } // Intraday extremes should be ignored for 20d close range
    );

    const item = buildBriefItem(makeInstrument("ALPHAENG"), series, "2026-11-21");

    expect(item.status).toBe("ok");
    expect(item.close).toBe(125);
    expect(item.previousClose).toBe(119);
    expect(item.dayChangePct).toBeCloseTo(5.04, 2);
    expect(item.avgVolume20d).toBe(100_000);
    expect(item.volumeRatio).toBeCloseTo(2.6, 2);
    expect(item.high20d).toBe(119);
    expect(item.low20d).toBe(100);
    expect(item.flags.map((f) => f.code)).toEqual([
      "large_move",
      "volume_spike",
      "new_20d_high",
    ]);
    expect(item.highestFlagLevel).toBe("critical");
  });

  it("ignores rows after the requested brief date and handles skipped trading days", () => {
    const dates = [
      "2026-10-01",
      "2026-10-02",
      "2026-10-05",
      "2026-10-06",
      "2026-10-07",
      "2026-10-08",
      "2026-10-09",
      "2026-10-12",
      "2026-10-13",
      "2026-10-14",
      "2026-10-15",
      "2026-10-16",
      "2026-10-19",
      "2026-10-20",
      "2026-10-21",
      "2026-10-22",
      "2026-10-23",
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
      "2026-10-30", // Skips 2026-10-29
      "2026-11-02", // Future row relative to briefDate
    ];
    const closes = [...Array(20).fill(100), 103, 200];
    const volumes = [...Array(20).fill(10_000), 10_000, 999_999];
    const series = makeSeries("GANGAPHARMA", closes, volumes, { dates });

    const item = buildBriefItem(
      makeInstrument("GANGAPHARMA", "Pharma"),
      series,
      "2026-10-30"
    );

    expect(item.status).toBe("ok");
    expect(item.close).toBe(103);
    expect(item.previousClose).toBe(100);
    expect(item.dayChangePct).toBe(3);
    expect(item.volumeRatio).toBe(1);
    expect(item.historyDays).toBe(21);
  });

  it("returns 'Not enough history' and no flags when fewer than 21 trading days exist", () => {
    const series = makeSeries(
      "HORIZONAUTO",
      Array(20).fill(500),
      Array(20).fill(100_000)
    );
    const item = buildBriefItem(
      makeInstrument("HORIZONAUTO", "Auto"),
      series,
      "2026-11-20"
    );

    expect(item.status).toBe("insufficient_history");
    expect(item.statusLabel).toBe("Not enough history");
    expect(item.flags).toEqual([]);
    expect(item.highestFlagLevel).toBe("none");
    expect(item.close).toBe(500);
    expect(item.dayChangePct).toBeNull();
  });

  it("returns 'not_traded' when the stock has no row on the brief date", () => {
    const series = makeSeries("GANGAPHARMA", [100, 102], [1000, 1000]);
    const item = buildBriefItem(
      makeInstrument("GANGAPHARMA", "Pharma"),
      series,
      "2026-11-05"
    );

    expect(item.status).toBe("not_traded");
    expect(item.flags).toEqual([]);
    expect(item.close).toBeNull();
  });
});

describe("buildFactualSentence", () => {
  it("matches the factual template for up, down, and flat moves without advisory language", () => {
    const up = buildFactualSentence("ALPHAENG", 1412.71, 3.2, 2.64);
    expect(up).toBe(
      "ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume."
    );

    const down = buildFactualSentence("DELTAPOWER", 337.43, -6.4, 3.06);
    expect(down).toBe(
      "DELTAPOWER closed at ₹337.43, down 6.40%, on 3.1 times its 20-day average volume."
    );

    const flat = buildFactualSentence("EVERGREENFMCG", 1827.5, 0, 1.11);
    expect(flat).toBe(
      "EVERGREENFMCG closed at ₹1,827.50, flat, on 1.1 times its 20-day average volume."
    );

    for (const text of [up, down, flat]) {
      expect(text.toLowerCase()).not.toMatch(/\b(buy|sell|hold|target|predict)\b/);
    }
  });
});

describe("buildBrief ordering and sector summary", () => {
  it("orders by highest flag level (critical > caution > info > none), then largest absolute move", () => {
    // Prior 20 closes alternate 99..101 so a 100.5 close stays inside [99, 101] with no 20d high flag.
    const baseCloses: number[] = Array.from({ length: 20 }, (_, i) =>
      i % 2 === 0 ? 99 : 101
    );
    // Ensure index 19 (previous day close) is 100 for simple % math.
    baseCloses[19] = 100;
    const baseVolumes = Array(20).fill(100_000);
    const lowHistDates = Array.from({ length: 15 }, (_, i) =>
      `2026-11-${String(i + 7).padStart(2, "0")}`
    );

    const instruments = [
      makeInstrument("NONE_SMALL", "FMCG"),
      makeInstrument("INFO_ONLY", "IT"),
      makeInstrument("CAUTION_VOL", "Chemicals"),
      makeInstrument("CAUTION_MOVE", "Capital Goods"),
      makeInstrument("CRIT_SMALLER", "Power"),
      makeInstrument("CRIT_LARGER", "Banking"),
      makeInstrument("LOW_HIST", "Auto"),
    ];

    const prices = new Map<string, DailyPriceRecord[]>([
      ["NONE_SMALL", makeSeries("NONE_SMALL", [...baseCloses, 100.5], [...baseVolumes, 100_000])],
      ["INFO_ONLY", makeSeries("INFO_ONLY", [...baseCloses, 101.2], [...baseVolumes, 100_000])],
      ["CAUTION_VOL", makeSeries("CAUTION_VOL", [...baseCloses, 100.5], [...baseVolumes, 250_000])],
      ["CAUTION_MOVE", makeSeries("CAUTION_MOVE", [...baseCloses, 96.5], [...baseVolumes, 100_000])],
      ["CRIT_SMALLER", makeSeries("CRIT_SMALLER", [...baseCloses, 105.5], [...baseVolumes, 100_000])],
      ["CRIT_LARGER", makeSeries("CRIT_LARGER", [...baseCloses, 92], [...baseVolumes, 100_000])],
      [
        "LOW_HIST",
        makeSeries("LOW_HIST", Array(15).fill(100), Array(15).fill(100_000), {
          dates: lowHistDates,
        }),
      ],
    ]);

    const brief = buildBrief(instruments, prices, "2026-11-21");

    expect(brief.items.map((item) => item.symbol)).toEqual([
      "CRIT_LARGER",
      "CRIT_SMALLER",
      "CAUTION_MOVE",
      "CAUTION_VOL",
      "INFO_ONLY",
      "NONE_SMALL",
      "LOW_HIST",
    ]);

    expect(brief.counts).toEqual({
      total: 7,
      critical: 2,
      caution: 2,
      info: 1,
      noFlags: 1,
      insufficientHistory: 1,
    });

    const banking = brief.sectors.find((s) => s.sector === "Banking");
    expect(banking).toEqual({
      sector: "Banking",
      up: 0,
      down: 1,
      flat: 0,
      insufficientHistory: 0,
      total: 1,
    });
  });
});
