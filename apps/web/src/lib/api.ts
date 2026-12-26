import type {
  BriefResponse,
  InstrumentsResponse,
  WatchlistEntry,
} from "./types";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code: string | undefined;

    try {
      const body = (await response.json()) as { error?: string; code?: string };
      if (body.error) message = body.error;
      if (body.code) code = body.code;
    } catch {
      // Keep fallback status message when error response isn't JSON.
    }

    throw new ApiError(message, response.status, code);
  }

  return (await response.json()) as T;
}

export function fetchBrief(date?: string): Promise<BriefResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return requestJson<BriefResponse>(`/brief${query}`);
}

export function fetchInstruments(): Promise<InstrumentsResponse> {
  return requestJson<InstrumentsResponse>("/instruments");
}

export function addToWatchlist(
  symbol: string
): Promise<{ item: WatchlistEntry }> {
  return requestJson<{ item: WatchlistEntry }>("/watchlist", {
    method: "POST",
    body: JSON.stringify({ symbol }),
  });
}

export function removeFromWatchlist(
  symbol: string
): Promise<{ removed: boolean; symbol: string }> {
  return requestJson<{ removed: boolean; symbol: string }>(
    `/watchlist/${encodeURIComponent(symbol)}`,
    { method: "DELETE" }
  );
}
