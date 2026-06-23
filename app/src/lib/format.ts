const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthYear(iso: string): string {
  const [y, m] = iso.slice(0, 10).split("-");
  return `${MONTHS[Number(m) - 1] ?? "?"} ${y}`;
}

/** Human duration between two ISO dates, e.g. "9.7 yr" or "8 mo". */
export function durationFrom(sinceISO: string, refISO: string): string {
  const a = new Date(`${sinceISO.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${refISO.slice(0, 10)}T00:00:00Z`).getTime();
  const days = Math.max(0, (b - a) / 86_400_000);
  const years = days / 365.25;
  if (years >= 1) return `${years.toFixed(1)} yr`;
  return `${Math.max(1, Math.round(days / 30.4))} mo`;
}
