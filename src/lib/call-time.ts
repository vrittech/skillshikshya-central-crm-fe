/**
 * A call's length as typed, in seconds. Minutes, then seconds after a dot,
 * colon or comma, the way the backend reads duration_input:
 *   "5" → 5 min, "0.7" → 7 sec, "1.5" / "1:5" / "1,5" → 1 min 5 sec,
 *   "1.30" → 1 min 30 sec, "1.05" → 1 min 5 sec, ":45" → 45 sec.
 * Empty is zero. Log Call opts into bare seconds, unit suffixes and overflow.
 */
export function parseCallTime(
  text: string,
  bareUnit: "minutes" | "seconds" = "minutes",
): number | null {
  const typed = text.trim();
  if (!typed) return 0;
  if (bareUnit === "seconds") {
    if (/^\d{1,5}$/.test(typed)) return Number(typed);
    const units = /^(\d{1,3})\s*m(?:\s*(\d{1,2})\s*s)?$/i.exec(typed);
    if (units) return Number(units[1]) * 60 + Number(units[2] || 0);
  }
  const match = /^(\d{0,3})\s*(?:[.:,]\s*(\d{0,2}))?$/.exec(typed);
  if (!match || !/\d/.test(typed)) return null;
  const minutes = Number(match[1] || 0);
  const seconds = Number(match[2] || 0);
  if (bareUnit === "minutes" && seconds > 59) return null;
  return minutes * 60 + seconds;
}
