import type { SectorSummaryItem } from "@/lib/types";

interface SectorStripProps {
  sectors: SectorSummaryItem[];
}

export function SectorStrip({ sectors }: SectorStripProps) {
  if (sectors.length === 0) return null;

  return (
    <section
      aria-label="Sector summary"
      className="border-y border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 sm:px-5"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <span className="shrink-0 text-xs font-semibold text-[var(--ink-secondary)]">
          Sectors:
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {sectors.map((sector) => (
            <div
              key={sector.sector}
              className="flex items-center gap-1.5 text-[13px] text-[var(--ink-secondary)]"
            >
              <span className="font-medium text-[var(--ink)]">
                {sector.sector}
              </span>
              <span className="flex items-center gap-1 text-xs font-medium tabular-nums">
                {sector.up > 0 && (
                  <span className="text-[var(--up)]">{sector.up} up</span>
                )}
                {sector.down > 0 && (
                  <span className="text-[var(--down)]">{sector.down} down</span>
                )}
                {sector.flat > 0 && (
                  <span className="text-[var(--ink-muted)]">{sector.flat} flat</span>
                )}
                {sector.insufficientHistory > 0 && (
                  <span
                    className="text-[var(--ink-muted)]"
                    title="Insufficient history or no data for date"
                  >
                    {sector.insufficientHistory} n/a
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
