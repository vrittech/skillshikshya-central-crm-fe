/**
 * A call's length as typed, in seconds, read the way the backend reads it:
 *   "4:19" / "4.19" / "4,19" / "4m19s" / "259" → 259 sec, "4.5" → 4 min 5 sec,
 *   "7:89" → 8 min 29 sec (overflow carries). A bare number is seconds.
 * Empty is 0. null when it can't be read.
 */
export function parseCallTime(text: string): number | null {
  const typed = text.trim().toLowerCase();
  if (!typed) return 0;
  if (/^\d{1,5}$/.test(typed)) return Number(typed);
  const match =
    /^(\d{0,3})\s*[.:,]\s*(\d{1,2})$/.exec(typed) ?? /^(\d{1,3})\s*m\s*(\d{1,2})\s*s$/.exec(typed);
  if (!match) return null;
  return Number(match[1] || 0) * 60 + Number(match[2]);
}
