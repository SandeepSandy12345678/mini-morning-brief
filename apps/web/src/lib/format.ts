const inrFormatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatInr(value: number | null): string {
  if (value === null) return "—";
  return `₹${inrFormatter.format(value)}`;
}

export function formatSignedPct(value: number | null): string {
  if (value === null) return "—";
  if (Math.abs(value) < 0.005) return "0.00%";
  const sign = value > 0 ? "+" : "−";
  return `${sign}${Math.abs(value).toFixed(2)}%`;
}

export function formatRatio(value: number | null): string {
  if (value === null) return "—";
  return `${value.toFixed(2)}×`;
}

export function formatVolumeCompact(volume: number | null): string {
  if (volume === null) return "—";
  if (volume >= 10_000_000) return `${(volume / 10_000_000).toFixed(2)} Cr`;
  if (volume >= 100_000) return `${(volume / 100_000).toFixed(2)} L`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)} K`;
  return String(volume);
}

export function formatDateShort(isoDate: string): string {
  const parts = isoDate.split("-").map(Number);
  const year = parts[0];
  const month = parts[1];
  const day = parts[2];
  if (!year || !month || !day || month < 1 || month > 12) return isoDate;
  return `${day} ${MONTH_NAMES[month - 1]} ${year}`;
}
