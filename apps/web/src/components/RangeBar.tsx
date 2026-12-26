import { formatInr } from "@/lib/format";

interface RangeBarProps {
  low20d: number;
  high20d: number;
  close: number;
}

export function RangeBar({ low20d, high20d, close }: RangeBarProps) {
  const minVal = Math.min(low20d, close);
  const maxVal = Math.max(high20d, close);
  const span = maxVal - minVal || 1;

  const bandStartPct = ((low20d - minVal) / span) * 100;
  const bandWidthPct = Math.max(4, ((high20d - low20d) / span) * 100);
  const closePct = ((close - minVal) / span) * 100;

  const isBreakoutHigh = close > high20d;
  const isBreakoutLow = close < low20d;

  const markerColor = isBreakoutHigh
    ? "bg-[var(--info)]"
    : isBreakoutLow
      ? "bg-[var(--critical)]"
      : "bg-[var(--ink)]";

  return (
    <div className="space-y-1.5">
      <div
        className="relative h-2 w-full rounded-[2px] bg-[#e5e7eb]"
        role="img"
        aria-label={`Close ${formatInr(close)} compared to prior 20-day close range ${formatInr(low20d)} to ${formatInr(high20d)}`}
      >
        {/* Prior 20-day close band */}
        <div
          className="absolute top-0 bottom-0 rounded-[2px] bg-[#cbd2dc]"
          style={{
            left: `${bandStartPct}%`,
            width: `${Math.min(100 - bandStartPct, bandWidthPct)}%`,
          }}
        />
        {/* Current close tick */}
        <div
          className={`absolute -top-0.5 -bottom-0.5 w-[3px] -translate-x-1/2 rounded-[1px] ${markerColor}`}
          style={{ left: `${closePct}%` }}
        />
      </div>
      <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--ink-muted)]">
        <span>{formatInr(low20d)}</span>
        <span>{formatInr(high20d)}</span>
      </div>
    </div>
  );
}
