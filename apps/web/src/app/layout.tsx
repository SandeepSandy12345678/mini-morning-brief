import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mini Morning Brief",
  description:
    "Fact-only pre-market stock brief calculated from end-of-day price and volume data.",
  icons: {
    icon: "/icon.svg",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col">
        <Header />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 sm:py-7">
          {children}
        </main>
        <footer className="border-t border-[var(--border)] bg-[var(--paper)]">
          <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-1 px-4 py-4 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
            <p>
              Factual end-of-day summary only. No investment advice, targets, or
              price predictions.
            </p>
            <p className="font-mono text-[11px]">Sample market data · ₹ INR</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
