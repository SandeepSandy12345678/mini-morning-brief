export type FlagLevel = "critical" | "caution" | "info";

export type FlagCode =
  | "large_move"
  | "notable_move"
  | "volume_spike"
  | "new_20d_high"
  | "new_20d_low";

export interface BriefFlag {
  code: FlagCode;
  label: string;
  level: FlagLevel;
  detail: string;
}

export type BriefItemStatus = "ok" | "insufficient_history" | "not_traded";

export interface BriefItem {
  symbol: string;
  name: string;
  sector: string;
  status: BriefItemStatus;
  statusLabel: string | null;
  historyDays: number;
  previousClose: number | null;
  close: number | null;
  dayChangePct: number | null;
  volume: number | null;
  avgVolume20d: number | null;
  volumeRatio: number | null;
  high20d: number | null;
  low20d: number | null;
  flags: BriefFlag[];
  highestFlagLevel: FlagLevel | "none";
  sentence: string;
}

export interface SectorSummaryItem {
  sector: string;
  up: number;
  down: number;
  flat: number;
  insufficientHistory: number;
  total: number;
}

export interface BriefResponse {
  date: string;
  displayDate: string;
  latestDate: string;
  availableDates: string[];
  counts: {
    total: number;
    critical: number;
    caution: number;
    info: number;
    noFlags: number;
    insufficientHistory: number;
  };
  sectors: SectorSummaryItem[];
  items: BriefItem[];
}

export interface InstrumentSummary {
  symbol: string;
  name: string;
  sector: string;
  tradingDays: number;
  latestDate: string | null;
  latestClose: number | null;
  inWatchlist: boolean;
}

export interface InstrumentsResponse {
  instruments: InstrumentSummary[];
  latestDate: string | null;
}

export interface WatchlistEntry {
  symbol: string;
  name: string;
  sector: string;
  addedAt: string;
}
