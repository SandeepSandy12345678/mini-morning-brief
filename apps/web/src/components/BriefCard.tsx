import {
  formatInr,
  formatRatio,
  formatSignedPct,
  formatVolumeCompact,
} from "@/lib/format";
import type { BriefFlag, BriefItem, FlagLevel } from "@/lib/types";
import { RangeBar } from "./RangeBar";

const ACCENT_BAR: Record<FlagLevel | "none", string> = {
  critical: "border-l-[var(--critical)]",
  caution: "border-l-[var(--caution)]",
  info: "border-l-[var(--info)]",
  none: "border-l-[var(--border-strong)]",
};

const FLAG_STYLES: Record<FlagLevel, string> = {
  critical:
    "bg-[var(--critical-bg)] text-[var(--critical)] border-[var(--critical-border)]",
  caution:
    "bg-[var(--caution-bg)] text-[var(--caution)] border-[var(--caution-border)]",
  info: "bg-[var(--info-bg)] text-[var(--info)] border-[var(--info-border)]",
};

function FlagBadge({ flag }: { flag: BriefFlag }) {
  return (
    <span
      title={flag.detail}
      className={`inline-flex items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[11px] font-medium ${FLAG_STYLES[flag.level]}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full bg-current"
        aria-hidden="true"
      />
      {flag.label}
    </span>
  );
}

export function BriefCard({ item }: { item: BriefItem }) {
  const isReady = item.status === "ok";
  const accent =
    isReady ? ACCENT_BAR[item.highestFlagLevel] : "border-l-[var(--border)]";

  const changeColor =
    item.dayChangePct === null || Math.abs(item.dayChangePct) < 0.005
      ? "text-[var(--ink-secondary)]"
      : item.dayChangePct > 0
        ? "text-[var(--up)]"
        : "text-[var(--down)]";

  return (
    <article
      className={`flex h-full flex-col rounded-[5px] border border-l-[3px] border-[var(--border)] ${accent} bg-[var(--surface)] transition-colors hover:border-[var(--border-strong)]`}
    >
      {/* Header: ticker, company, sector, flags */}
      <div className="flex flex-col gap-2.5 px-4 pt-4 pb-3 sm:flex-row sm:items-start sm:justify-between sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h2 className="font-mono text-[15px] font-semibold tracking-[0.01em] text-[var(--ink)]">
              {item.symbol}
            </h2>
            <span className="truncate text-sm text-[var(--ink-secondary)]">
              {item.name}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            {item.sector}
            {item.historyDays > 0 && !isReady && (
              <span> · {item.historyDays} trading days recorded</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
          {isReady && item.flags.length > 0 ? (
            item.flags.map((flag) => <FlagBadge key={flag.code} flag={flag} />)
          ) : isReady ? (
            <span className="inline-flex items-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--ink-muted)]">
              No flags
            </span>
          ) : (
            <span className="inline-flex items-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--ink-secondary)]">
              {item.statusLabel ?? "Not enough history"}
            </span>
          )}
        </div>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-x-5 gap-y-3 border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 sm:grid-cols-[1fr_1fr_1fr_1.4fr] sm:px-5">
        <div>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">
            Close
          </p>
          <p className="mt-0.5 font-mono text-[15px] font-medium tabular-nums text-[var(--ink)]">
            {formatInr(item.close)}
          </p>
          {item.previousClose !== null && (
            <p className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
              prev {formatInr(item.previousClose)}
            </p>
          )}
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">
            Day change
          </p>
          <p
            className={`mt-0.5 font-mono text-[15px] font-medium tabular-nums ${changeColor}`}
          >
            {formatSignedPct(item.dayChangePct)}
          </p>
          {isReady && (
            <p className="font-mono text-[11px] text-[var(--ink-muted)]">
              {item.dayChangePct !== null && Math.abs(item.dayChangePct) < 0.005
                ? "unchanged"
                : item.dayChangePct !== null && item.dayChangePct > 0
                  ? "session gain"
                  : "session drop"}
            </p>
          )}
        </div>

        <div>
          <p className="text-[11px] font-medium text-[var(--ink-muted)]">
            Volume vs 20d
          </p>
          <p
            className={`mt-0.5 font-mono text-[15px] font-medium tabular-nums ${
              item.volumeRatio !== null && item.volumeRatio >= 2
                ? "text-[var(--caution)]"
                : "text-[var(--ink)]"
            }`}
          >
            {formatRatio(item.volumeRatio)}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
            {formatVolumeCompact(item.volume)}
            {item.avgVolume20d !== null
              ? ` / ${formatVolumeCompact(item.avgVolume20d)}`
              : ""}
          </p>
        </div>

        <div className="col-span-2 sm:col-span-1">
          <p className="mb-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
            20-day close range
          </p>
          {isReady &&
          item.low20d !== null &&
          item.high20d !== null &&
          item.close !== null ? (
            <RangeBar
              low20d={item.low20d}
              high20d={item.high20d}
              close={item.close}
            />
          ) : (
            <p className="font-mono text-xs text-[var(--ink-muted)]">
              Requires 20 prior sessions
            </p>
          )}
        </div>
      </div>

      {/* Plain factual template sentence */}
      <div className="mt-auto border-t border-[var(--border-subtle)] px-4 py-3 sm:px-5">
        <p className="text-[13.5px] leading-relaxed text-[var(--ink)]">
          {item.sentence}
        </p>
      </div>
    </article>
  );
}
