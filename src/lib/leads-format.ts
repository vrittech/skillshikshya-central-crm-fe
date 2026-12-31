/** Formatting helpers for the lead CRM. Locale: Nepal (NPR, en-IN grouping). */

/** Nepal timezone offset */
export const NEPAL_OFFSET = "+05:45";

/** The moment `d` written in Nepal time: "2026-07-22T17:06:49+05:45".
 *  Whatever the browser's own time zone is, so a laptop set to UTC still saves Nepal time.
 */
export function formatDateToNepalIso(d: Date): string {
  const { date, time } = nepalParts(d.toISOString());
  return `${date}T${time}${NEPAL_OFFSET}`;
}

/** Convert a local datetime string (from <input type="datetime-local">) to ISO with Nepal offset.
 *  The input has no timezone info — we assume the user intends Nepal time, so the typed
 *  date and time are kept as they are, whatever the browser's time zone.
 *  Output: "2026-07-22T17:06:49+05:45"
 */
export function toNepalIso(local: string): string {
  if (!local) return "";
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2})?/.exec(local);
  if (!m) return local;
  return `${m[1]}T${m[2]}${m[3] ?? ":00"}${NEPAL_OFFSET}`;
}

export function formatNPR(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return `NPR ${amount.toLocaleString("en-IN")}`;
}

const DATE_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const DATETIME_FMT = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const TIME_FMT = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatDate(iso: string | undefined): string {
  if (!iso) return "—";
  return DATE_FMT.format(new Date(iso));
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  return DATETIME_FMT.format(new Date(iso));
}

const NEPAL_DATETIME_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const NEPAL_FULL_FMT = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
});

/**
 * "28 Oct 2026, 11:15 pm" in Nepal time, whatever the browser's time zone. For
 * lists that are filtered and counted by Nepal day (the Calls page), so a row
 * never shows a different day from the one it was counted under.
 * `full` adds the weekday and the seconds: "Wed, 28 Oct 2026, 11:15:07 pm".
 */
export function formatNepalDateTime(iso: string | undefined, full = false): string {
  if (!iso || isNaN(new Date(iso).getTime())) return "—";
  return (full ? NEPAL_FULL_FMT : NEPAL_DATETIME_FMT).format(new Date(iso));
}

export function formatTime(iso: string | undefined): string {
  if (!iso) return "—";
  return TIME_FMT.format(new Date(iso));
}

/** Today's Nepal date, "2026-12-07", by the clock now (not when the app loaded). */
export function nepalToday(): string {
  return nepalParts(new Date().toISOString()).date;
}

/** Calendar days in Nepal from today to the time: 0 today, 1 tomorrow, -1 yesterday. */
export function daysFromToday(iso: string): number {
  const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
  return Math.round((day(nepalParts(iso).date) - day(nepalToday())) / 86_400_000);
}

/** "3 days ago", "in 2 days", "today" — Nepal calendar days from today. */
export function relativeToToday(iso: string | undefined): string {
  if (!iso || isNaN(new Date(iso).getTime())) return "—";
  const days = daysFromToday(iso);
  if (days === 0) return "today";
  if (days === -1) return "yesterday";
  if (days === 1) return "tomorrow";
  if (days < 0) return `${Math.abs(days)} days ago`;
  return `in ${days} days`;
}

/** "just now", "12m", "3h", "5d" since the time (for list rows). */
export function timeAgo(iso: string | undefined): string {
  if (!iso) return "—";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/** Its time has passed (a day with no time: once that day is over). */
export function isOverdue(iso: string | undefined): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

/** On today's Nepal date. */
export function isDueToday(iso: string | undefined): boolean {
  if (!iso || isNaN(new Date(iso).getTime())) return false;
  return nepalParts(iso).date === nepalToday();
}

/* ------------------------------------------------ follow-up day and time */
// A follow-up can be set for a day with no time. It is saved at 23:59:59
// Nepal time that day (the backend's apps/lead/followup_time.py), so it is
// due all day. A time picked on screen never has seconds.

const NEPAL_OFFSET_MINUTES = 5 * 60 + 45;

/** The Nepal date ("2026-12-03") and time ("15:30:00") of an ISO time. */
function nepalParts(iso: string): { date: string; time: string } {
  const shifted = new Date(new Date(iso).getTime() + NEPAL_OFFSET_MINUTES * 60_000).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 19) };
}

/** True for a follow-up set for a day with no time. */
export function isAnyTime(iso: string | null | undefined): boolean {
  if (!iso || isNaN(new Date(iso).getTime())) return false;
  return nepalParts(iso).time === "23:59:59";
}

/** "3 Dec 2026" for a day with no time, else "3 Dec 2026, 3:00 pm". */
export function formatDue(iso: string | null | undefined): string {
  if (!iso) return "—";
  return isAnyTime(iso) ? formatDate(iso) : formatDateTime(iso);
}

/** "Any time" for a day with no time, else "3:00 pm". */
export function formatDueTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return isAnyTime(iso) ? "Any time" : formatTime(iso);
}

/** Date input ("2026-12-03") + optional time input ("15:30") → ISO in Nepal time. */
export function followUpIso(date: string, time: string): string {
  return time ? `${date}T${time}:00${NEPAL_OFFSET}` : `${date}T23:59:59${NEPAL_OFFSET}`;
}

/** 09:00 that day: the reminder for a follow-up with no time. */
export function morningOf(date: string): string {
  return `${date}T09:00:00${NEPAL_OFFSET}`;
}

/** ISO → values for the date and time inputs (time empty for a day with no time). */
export function splitFollowUp(iso: string | null | undefined): { date: string; time: string } {
  if (!iso || isNaN(new Date(iso).getTime())) return { date: "", time: "" };
  const { date, time } = nepalParts(iso);
  return { date, time: time === "23:59:59" ? "" : time.slice(0, 5) };
}

export function formatDuration(seconds: number | undefined): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s} sec`;
  return `${m} min ${s.toString().padStart(2, "0")} sec`;
}

/** 42 -> "0:42", 125 -> "2:05". */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function initialsOf(name: string | null | undefined): string {
  if (!name) return "?";
  return (
    name
      .split(/\s+/)
      .map((p) => p[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"
  );
}

/**
 * A Nepali number the standard way: mobiles 98X-XXXXXXX (with or without
 * +977 saved), landlines 01-XXXXXXX or 0XX-XXXXXX. Other numbers as saved.
 */
export function formatPhone(phone: string | null | undefined): string {
  if (phone == null) return "—";
  let digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("00977")) digits = digits.slice(5);
  else if (digits.startsWith("977") && digits.length > 10) digits = digits.slice(3);
  else if (phone.trim().startsWith("+")) return phone;
  if (digits.length === 10 && digits.startsWith("9")) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 8 && /^[1-8]/.test(digits)) digits = `0${digits}`; // landline saved after +977
  if (digits.length === 9 && digits.startsWith("01")) return `01-${digits.slice(2)}`;
  if (digits.length === 9 && digits.startsWith("0")) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return phone;
}
