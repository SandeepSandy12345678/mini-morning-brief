"use client";

import { Check, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addToWatchlist,
  ApiError,
  fetchInstruments,
  removeFromWatchlist,
} from "@/lib/api";
import { formatDateShort, formatInr } from "@/lib/format";
import type { InstrumentSummary } from "@/lib/types";

export function WatchlistView() {
  const [instruments, setInstruments] = useState<InstrumentSummary[]>([]);
  const [latestDate, setLatestDate] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sectorFilter, setSectorFilter] = useState("All");
  const [loading, setLoading] = useState(true);
  const [pendingSymbol, setPendingSymbol] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadInstruments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetchInstruments();
      setInstruments(response.instruments);
      setLatestDate(response.latestDate);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Could not load available instruments. Check that the API server is running."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInstruments();
  }, [loadInstruments]);

  const sectors = useMemo(() => {
    const unique = new Set(instruments.map((i) => i.sector));
    return ["All", ...[...unique].sort()];
  }, [instruments]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return instruments.filter((inst) => {
      if (sectorFilter !== "All" && inst.sector !== sectorFilter) return false;
      if (!query) return true;
      return (
        inst.symbol.toLowerCase().includes(query) ||
        inst.name.toLowerCase().includes(query) ||
        inst.sector.toLowerCase().includes(query)
      );
    });
  }, [instruments, search, sectorFilter]);

  const followedCount = instruments.filter((i) => i.inWatchlist).length;

  const handleToggle = async (inst: InstrumentSummary) => {
    setPendingSymbol(inst.symbol);
    setError(null);
    setFeedback(null);

    try {
      if (inst.inWatchlist) {
        await removeFromWatchlist(inst.symbol);
        setInstruments((prev) =>
          prev.map((row) =>
            row.symbol === inst.symbol ? { ...row, inWatchlist: false } : row
          )
        );
        setFeedback(`Removed ${inst.symbol} from your watchlist.`);
      } else {
        await addToWatchlist(inst.symbol);
        setInstruments((prev) =>
          prev.map((row) =>
            row.symbol === inst.symbol ? { ...row, inWatchlist: true } : row
          )
        );
        setFeedback(`Added ${inst.symbol} to your watchlist.`);
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : `Could not update ${inst.symbol}. Please try again.`
      );
    } finally {
      setPendingSymbol(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="flex flex-col gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--ink-muted)]">
            Instruments · Watchlist management
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal tracking-[-0.02em] text-[var(--ink)] sm:text-[2.2rem]">
            Watchlist
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-secondary)]">
            {followedCount} of {instruments.length} stocks followed
            {latestDate && (
              <>
                {" · "}Data as of{" "}
                <span className="font-mono text-[13px] font-medium text-[var(--ink)]">
                  {formatDateShort(latestDate)}
                </span>
              </>
            )}
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center self-start rounded-[4px] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--border-strong)] sm:self-end"
        >
          View morning brief →
        </Link>
      </section>

      {/* Search + sector filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ticker or name…"
            aria-label="Filter instruments"
            className="h-9 w-full rounded-[4px] border border-[var(--border)] bg-[var(--surface)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--ink)] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {sectors.map((sector) => {
            const active = sectorFilter === sector;
            return (
              <button
                key={sector}
                type="button"
                onClick={() => setSectorFilter(sector)}
                className={`shrink-0 rounded-[3px] border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)]"
                }`}
              >
                {sector}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback / Error banners */}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-[5px] border border-[var(--critical-border)] bg-[var(--critical-bg)] px-4 py-3 text-sm text-[var(--critical)]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadInstruments()}
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--critical-border)] bg-white px-2.5 py-1 text-xs font-medium"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {feedback && !error && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs font-medium text-[var(--ink-secondary)]"
        >
          <Check className="h-3.5 w-3.5 text-[var(--up)]" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && instruments.length === 0 ? (
        <div className="h-64 animate-pulse rounded-[5px] border border-[var(--border)] bg-[var(--surface)]" />
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-[5px] border border-[var(--border)] bg-[var(--surface)] sm:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)] font-mono text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--ink-muted)]">
                  <th className="px-4 py-2.5">Symbol</th>
                  <th className="px-4 py-2.5">Company</th>
                  <th className="px-4 py-2.5">Sector</th>
                  <th className="px-4 py-2.5 text-right">Latest close</th>
                  <th className="px-4 py-2.5 text-right">History</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((inst) => {
                  const busy = pendingSymbol === inst.symbol;
                  const lowHistory = inst.tradingDays < 21;
                  return (
                    <tr
                      key={inst.symbol}
                      className="transition-colors hover:bg-[var(--surface-subtle)]/70"
                    >
                      <td className="px-4 py-3 font-mono text-sm font-semibold text-[var(--ink)]">
                        {inst.symbol}
                      </td>
                      <td className="px-4 py-3 text-sm text-[var(--ink-secondary)]">
                        {inst.name}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--ink-muted)]">
                        {inst.sector}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-sm tabular-nums text-[var(--ink)]">
                        {formatInr(inst.latestClose)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            lowHistory
                              ? "text-[var(--caution)]"
                              : "text-[var(--ink-muted)]"
                          }
                          title={
                            lowHistory
                              ? "Fewer than 21 trading days; brief shows Not enough history"
                              : undefined
                          }
                        >
                          {inst.tradingDays}d
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggle(inst)}
                          className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-[4px] border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                            inst.inWatchlist
                              ? "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)] hover:border-[var(--critical-border)] hover:bg-[var(--critical-bg)] hover:text-[var(--critical)]"
                              : "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)] hover:opacity-90"
                          }`}
                        >
                          {busy ? (
                            "Saving…"
                          ) : inst.inWatchlist ? (
                            <>
                              <Trash2 className="h-3.5 w-3.5" />
                              Remove
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Add
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="space-y-2.5 sm:hidden">
            {filtered.map((inst) => {
              const busy = pendingSymbol === inst.symbol;
              const lowHistory = inst.tradingDays < 21;
              return (
                <div
                  key={inst.symbol}
                  className="flex items-center justify-between gap-3 rounded-[5px] border border-[var(--border)] bg-[var(--surface)] p-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-sm font-semibold text-[var(--ink)]">
                        {inst.symbol}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[var(--ink-secondary)]">
                        {formatInr(inst.latestClose)}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[var(--ink-secondary)]">
                      {inst.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {inst.sector} ·{" "}
                      <span className={lowHistory ? "text-[var(--caution)]" : ""}>
                        {inst.tradingDays}d history
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggle(inst)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-[4px] border px-3 py-2 text-xs font-medium disabled:opacity-50 ${
                      inst.inWatchlist
                        ? "border-[var(--border)] bg-[var(--surface)] text-[var(--ink-secondary)]"
                        : "border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]"
                    }`}
                  >
                    {busy ? "…" : inst.inWatchlist ? "Remove" : "+ Add"}
                  </button>
                </div>
              );
            })}
          </div>

          {filtered.length === 0 && (
            <div className="rounded-[5px] border border-[var(--border)] bg-[var(--surface)] px-5 py-8 text-center text-sm text-[var(--ink-secondary)]">
              No matching instruments found.
            </div>
          )}
        </>
      )}
    </div>
  );
}
