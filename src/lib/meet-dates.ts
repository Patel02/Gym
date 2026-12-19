// Meet dates: one place to turn what admins enter into a real date, and to
// work out "days left" from it, so nothing is typed in by hand.

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/**
 * Start date of a meet.
 * Prefers an explicit ISO `startDate` (yyyy-mm-dd). Falls back to parsing older
 * free-text values such as "July 18 – 22, 2026", "15-17 Jan 2026" or "July 2026".
 * Returns null when no date can be worked out.
 */
export function parseMeetStartDate(startDate?: string | null, dates?: string | null): Date | null {
  if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
    const [y, m, d] = startDate.trim().split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (!dates) return null;
  const text = dates.toLowerCase();

  const yearMatch = text.match(/\b(20\d{2})\b/);
  const monthMatch = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
  if (!yearMatch || !monthMatch) return null;
  const year = Number(yearMatch[1]);
  const month = MONTHS[monthMatch[1]];

  // First day number that isn't the year: "18 – 22" -> 18, "15-17 jan" -> 15.
  const dayMatch = text.replace(yearMatch[1], " ").match(/\b([0-3]?\d)\b/);
  const day = dayMatch ? Math.min(Math.max(Number(dayMatch[1]), 1), 31) : 1;
  const parsed = new Date(Date.UTC(year, month, day));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Whole days from today (UTC) until `date`; 0 when today, negative when past. */
export function daysUntil(date: Date | null, now: Date = new Date()): number | null {
  if (!date) return null;
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const target = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.round((target - today) / 86_400_000);
}

/** Adds a computed `daysLeft` (never negative) to a meet record read from storage. */
export function withComputedDaysLeft<T extends { startDate?: string; dates?: string; daysLeft?: number }>(
  meet: T,
): T & { daysLeft: number } {
  const days = daysUntil(parseMeetStartDate(meet.startDate, meet.dates));
  return { ...meet, daysLeft: days === null ? 0 : Math.max(days, 0) };
}

/** Human-readable label from ISO start/end dates, e.g. "18–22 Jul 2026". */
export function formatMeetDates(startDate?: string, endDate?: string): string {
  const start = parseMeetStartDate(startDate);
  if (!start) return "";
  const fmt = (d: Date, withMonth: boolean) =>
    d.toLocaleDateString("en-IN", { day: "numeric", ...(withMonth ? { month: "short", year: "numeric" } : {}), timeZone: "UTC" });
  const end = parseMeetStartDate(endDate);
  if (!end || end.getTime() === start.getTime()) return fmt(start, true);
  if (start.getUTCMonth() === end.getUTCMonth() && start.getUTCFullYear() === end.getUTCFullYear()) {
    return `${fmt(start, false)}–${fmt(end, true)}`;
  }
  return `${fmt(start, true)} – ${fmt(end, true)}`;
}

/**
 * The meet a live screen should show by default: the one closest to today
 * that already has results; otherwise the next upcoming meet; otherwise the latest.
 */
export function pickCurrentMeet<T extends { date: Date | string; _count?: { results: number } }>(meets: T[]): T {
  const now = Date.now();
  const dist = (m: T) => Math.abs(new Date(m.date).getTime() - now);
  const withResults = meets.filter((m) => (m._count?.results ?? 0) > 0).sort((a, b) => dist(a) - dist(b));
  if (withResults.length > 0) return withResults[0];
  const upcoming = meets
    .filter((m) => new Date(m.date).getTime() >= now - 86_400_000)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  return upcoming[0] ?? meets[0];
}
