// Formatting helpers. The application's time zone is Africa/Lusaka (CAT, UTC+2).

export const TIME_ZONE = "Africa/Lusaka";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: TIME_ZONE });
const shortDate = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: TIME_ZONE });
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: TIME_ZONE });
const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: TIME_ZONE,
});

/** "2026-12-17" is a calendar date, not an instant: anchor it at midday Lusaka time. */
function toDate(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00+02:00`) : new Date(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "Not set";
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "-";
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? value : shortDate.format(date);
}

export function formatWeekday(value: string): string {
  return weekday.format(toDate(value));
}

export function formatDateTime(value: string): string {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? value : dateTime.format(date);
}

/** What a councillor was elected for. */
export function seatLabel(councillor: { ward: string | null }): string {
  return councillor.ward ?? "Proportional representation";
}

/** Today's date in Lusaka as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parts; // en-CA formats as YYYY-MM-DD
}

const FIRST_YEAR = 2025;

/** Years to offer in a filter: next year back to the first year on record. */
export function yearOptions(today = todayIso()): number[] {
  const last = Number(today.slice(0, 4)) + 1;
  return Array.from({ length: last - FIRST_YEAR + 1 }, (_, i) => last - i);
}

export function formatZmw(amount: number): string {
  return `K ${new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(amount)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((toDate(toIso).getTime() - toDate(fromIso).getTime()) / 86_400_000);
}

export function isOverdue(targetDate: string | null, status: string, today = todayIso()): boolean {
  return Boolean(targetDate) && targetDate! < today && !["Completed", "Deferred"].includes(status);
}

/** "Good morning", "Good afternoon" or "Good evening", by the clock in Lusaka. */
export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: TIME_ZONE }).format(now));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** How far away a date is, in everyday words: "Today", "Tomorrow", "In 7 days". */
export function whenFromToday(dateIso: string, today = todayIso()): string {
  const days = daysBetween(today, dateIso);
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days === -1) return "Yesterday";
  if (days > 1) return `In ${days} days`;
  return `${-days} days ago`;
}
