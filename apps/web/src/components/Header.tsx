"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Header() {
  const pathname = usePathname();
  const isBrief = pathname === "/";
  const isWatchlist = pathname.startsWith("/watchlist");

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--paper)]">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[var(--ink)] text-[var(--paper)]">
            <svg
              width="14"
              height="14"
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
            >
              <rect x="2" y="7" width="2.5" height="7" fill="currentColor" />
              <rect x="6.75" y="3.5" width="2.5" height="10.5" fill="currentColor" />
              <rect x="11.5" y="8.5" width="2.5" height="5.5" fill="currentColor" />
              <circle cx="8" cy="2.1" r="1.4" fill="#D97706" />
            </svg>
          </span>
          <div className="leading-none">
            <span className="font-serif text-lg font-medium tracking-[-0.015em] text-[var(--ink)] sm:text-[1.2rem]">
              Mini Morning Brief
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary"
          className="flex items-center gap-1 sm:gap-2"
        >
          <Link
            href="/"
            className={`relative rounded-[4px] px-3 py-1.5 text-sm font-medium transition-colors ${
              isBrief
                ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent"
            }`}
          >
            Brief
          </Link>
          <Link
            href="/watchlist"
            className={`relative rounded-[4px] px-3 py-1.5 text-sm font-medium transition-colors ${
              isWatchlist
                ? "bg-[var(--surface)] text-[var(--ink)] border border-[var(--border)]"
                : "text-[var(--ink-secondary)] hover:text-[var(--ink)] border border-transparent"
            }`}
          >
            Watchlist
          </Link>
        </nav>
      </div>
    </header>
  );
}
