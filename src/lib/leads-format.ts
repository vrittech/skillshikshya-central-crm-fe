/** Formatting helpers for the lead CRM. Locale: Nepal (NPR, en-IN grouping). */

/** Nepal timezone offset */
export const NEPAL_OFFSET = "+05:45";

export function formatDateToNepalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const s = String(d.getSeconds()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:${min}:${s}${NEPAL_OFFSET}`;
}

/** Convert a local datetime string (from <input type="datetime-local">) to ISO with Nepal offset.
 *  The input has no timezone info — we assume the user intends Nepal time.
 *  Output: "2026-07-22T17:06:49+05:45"
 */
export function toNepalIso(local: string): string {
  if (!local) return "";
  const d = new Date(local);
  if (isNaN(d.getTime())) return local;
  return formatDateToNepalIso(d);
}

/** "Today" when the app loaded. */
export const TODAY = new Date();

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

export function formatTime(iso: string | undefined): string {
  if (!iso) return "—";
  return TIME_FMT.format(new Date(iso));
}

/** "3 days ago", "in 2 days", "today" — relative to TODAY. */
export function relativeToToday(iso: string | undefined): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  const now = TODAY.getTime();
  const diffMs = then - now;
  const day = 24 * 60 * 60 * 1000;
  const days = Math.round(diffMs / day);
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

export function isOverdue(iso: string | undefined): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < TODAY.getTime();
}

export function isDueToday(iso: string | undefined): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return (
    d.getFullYear() === TODAY.getFullYear() &&
    d.getMonth() === TODAY.getMonth() &&
    d.getDate() === TODAY.getDate()
  );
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

/** Mask a phone lightly for compact display while keeping it recognizable. */
export function formatPhone(phone: string | null | undefined): string {
  if (phone == null) return "—";
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("977") && digits.length === 13) {
    return `+977 ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return phone;
}
