"use client";

import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, fetchBrief } from "@/lib/api";
import { formatDateShort } from "@/lib/format";
import type { BriefResponse } from "@/lib/types";
import { BriefCard } from "./BriefCard";
import { SectorStrip } from "./SectorStrip";

type FilterKey = "all" | "critical" | "caution" | "info" | "clear" | "low_history";

function BriefSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-3.5 xl:grid-cols-2"
      aria-busy="true"
      aria-label="Loading morning brief"
    >
      {[1, 2, 3, 4].map((idx) => (
        <div
          key={idx}
          className="h-44 animate-pulse rounded-[5px] border border-[var(--border)] bg-[var(--surface)]"
        />
      ))}
    </div>
  );
}

export function BriefView() {
  const [data, setData] = useState<BriefResponse | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [activeFilter, setActiveFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBrief = useCallback(async (date?: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchBrief(date);
      setData(response);
      setSelectedDate(response.date);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not reach the brief API. Check that the backend server is running.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBrief();
  }, [loadBrief]);

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    setActiveFilter("all");
    void loadBrief(nextDate);
  };

  const dateIndex = useMemo(() => {
    if (!data || !selectedDate) return -1;
    return data.availableDates.indexOf(selectedDate);
  }, [data, selectedDate]);

  // availableDates is sorted newest -> oldest.
  const canGoNewer = dateIndex > 0;
  const canGoOlder =
    data !== null && dateIndex >= 0 && dateIndex < data.availableDates.length - 1;

  const filteredItems = useMemo(() => {
    if (!data) return [];
    switch (activeFilter) {
      case "critical":
        return data.items.filter((i) => i.highestFlagLevel === "critical");
      case "caution":
        return data.items.filter((i) => i.highestFlagLevel === "caution");
      case "info":
        return data.items.filter((i) => i.highestFlagLevel === "info");
      case "clear":
        return data.items.filter(
          (i) => i.status === "ok" && i.flags.length === 0
        );
      case "low_history":
        return data.items.filter((i) => i.status !== "ok");
      default:
        return data.items;
    }
  }, [data, activeFilter]);

  const filters: { key: FilterKey; label: string; count: number }[] = data
    ? [
        { key: "all", label: "All", count: data.counts.total },
        { key: "critical", label: "Critical", count: data.counts.critical },
        { key: "caution", label: "Caution", count: data.counts.caution },
        { key: "info", label: "Info", count: data.counts.info },
        { key: "clear", label: "No flags", count: data.counts.noFlags },
        {
          key: "low_history",
          label: "Low history",
          count: data.counts.insufficientHistory,
        },
      ]
    : [];

  return (
    <div className="space-y-5">
      {/* Masthead date heading + date picker */}
      <section className="flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            Pre-market brief · Fact-only summary
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-[2.2rem]">
            {data ? data.displayDate : "Morning Brief"}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            {data ? (
              <>
                Data as of{" "}
                <span className="font-mono text-[13px] font-medium text-[var(--ink)]">
                  {data.displayDate}
                </span>
                {data.date !== data.latestDate && (
                  <button
                    type="button"
                    onClick={() => handleDateChange(data.latestDate)}
                    className="ml-2.5 text-xs font-medium underline decoration-[var(--border-strong)] underline-offset-4 hover:text-[var(--ink)]"
                  >
                    Jump to latest ({formatDateShort(data.latestDate)})
                  </button>
                )}
              </>
            ) : (
              "Daily end-of-day price facts and rule-based flags for your watchlist."
            )}
          </p>
        </div>

        {/* Trading-day date switcher */}
        {data && data.availableDates.length > 0 && (
          <div className="flex items-center gap-1.5 self-start sm:self-end">
            <button
              type="button"
              disabled={!canGoOlder || loading}
              onClick={() => {
                const older = data.availableDates[dateIndex + 1];
                if (older) handleDateChange(older);
              }}
              aria-label="Previous trading day"
              className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <label className="sr-only" htmlFor="brief-date-select">
              Brief date
            </label>
            <select
              id="brief-date-select"
              value={selectedDate ?? data.date}
              disabled={loading}
              onChange={(e) => handleDateChange(e.target.value)}
              className="h-9 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs text-[var(--ink)] focus:border-[var(--ink)] focus:outline-none disabled:opacity-60"
            >
              {data.availableDates.map((iso) => (
                <option key={iso} value={iso}>
                  {formatDateShort(iso)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canGoNewer || loading}
              onClick={() => {
                const newer = data.availableDates[dateIndex - 1];
                if (newer) handleDateChange(newer);
              }}
              aria-label="Next trading day"
              className="flex h-9 w-9 items-center justify-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>

      {/* Error state */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[5px] border border-[var(--critical-border)] bg-[var(--critical-bg)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-sm text-[var(--critical)]">{error}</p>
          <button
            type="button"
            onClick={() => void loadBrief(selectedDate)}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-[4px] border border-[var(--critical-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--critical)] hover:bg-[#FEF8F8] sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !data && <BriefSkeleton />}

      {/* Loaded brief */}
      {data && data.items.length === 0 && (
        <div className="rounded-[5px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
          <h2 className="font-serif text-xl text-[var(--ink)]">
            Your watchlist is empty
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-secondary)]">
            Add stocks from the watchlist page to generate a factual pre-market
            brief for each one.
          </p>
          <Link
            href="/watchlist"
            className="mt-5 inline-flex items-center rounded-[4px] bg-[var(--ink)] px-4 py-2 text-sm font-medium text-[var(--paper)] transition-opacity hover:opacity-90"
          >
            Manage watchlist
          </Link>
        </div>
      )}

      {data && data.items.length > 0 && (
        <>
          <div className="overflow-hidden rounded-[5px] border border-[var(--border)] bg-[var(--surface)]">
            <SectorStrip sectors={data.sectors} />

            {/* Flag level filter strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-2.5 sm:px-5">
              {filters.map((filter) => {
                const isActive = activeFilter === filter.key;
                if (filter.key !== "all" && filter.count === 0) return null;

                return (
                  <button
                    key={filter.key}
                    type="button"
                    onClick={() => setActiveFilter(filter.key)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-[3px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink)]"
                    }`}
                  >
                    <span>{filter.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? "text-[var(--paper)]/80" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {filter.count}
                    </span>
                  </button>
                );
              })}

              <span className="ml-auto hidden shrink-0 text-[11px] text-[var(--ink-muted)] sm:inline">
                Sorted by flag severity, then move size
              </span>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3.5 transition-opacity xl:grid-cols-2 ${
              loading ? "opacity-60" : "opacity-100"
            }`}
          >
            {filteredItems.map((item) => (
              <BriefCard key={item.symbol} item={item} />
            ))}
          </div>

          {filteredItems.length === 0 && (
            <div className="rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--ink-secondary)]">
              No stocks match the selected filter on {data.displayDate}.
            </div>
          )}
        </>
      )}
    </div>
  );
}
