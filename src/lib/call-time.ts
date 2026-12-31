/**
 * A call's length as typed, in seconds. It reads what the backend's
 * `duration_input` reads (parse_duration_to_seconds in apps/callminutes/utils.py,
 * whose tests are the spec), so the preview under the field is what gets saved:
 *   "4:19" / "04:19" → 259     minutes : seconds
 *   "1:02:30"        → 3750    hours : minutes : seconds
 *   "4.19"           → 259     a dot is minutes . seconds, never a decimal
 *   "4.5"            → 245     one figure after the dot is seconds (4 min 05 sec)
 *   "4m19s"          → 259
 *   "259"            → 259     a bare number is seconds
 * Seconds and minutes past 59 carry: "7.89" and "7:89" → 509 (8 min 29 sec).
 * Also read here, for the keys people reach for: a comma for the dot
 * ("1,30"), no minutes (":45", ".7") and one unit alone ("4m", "19s").
 * Empty is 0. null when it can't be read.
 */
export function parseDurationToSeconds(text: string): number | null {
  const typed = text.trim().toLowerCase();
  if (!typed) return 0;

  // H:M:S or M:S. Each part is a whole number; an empty first part is 0.
  if (typed.includes(":")) {
    const parts = typed.split(":").map((part) => part.trim());
    if (parts.length > 3 || !parts.slice(1).every(isDigits) || !(parts[0] === "" || isDigits(parts[0]))) return null;
    return parts.reduce((total, part) => total * 60 + Number(part || 0), 0);
  }

  // M.SS: the figures after the dot are seconds, kept to two and padded on the left.
  const dotted = /^(\d*)\s*[.,]\s*(\d*)$/.exec(typed);
  if (dotted) {
    if (!dotted[1] && !dotted[2]) return null;
    return Number(dotted[1] || 0) * 60 + Number(dotted[2].slice(0, 2) || 0);
  }

  // 4m19s, 4m, 19s.
  const units = /^(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?$/.exec(typed);
  if (units && (units[1] || units[2])) return Number(units[1] || 0) * 60 + Number(units[2] || 0);

  return isDigits(typed) ? Number(typed) : null;
}

function isDigits(text: string) {
  return /^\d+$/.test(text);
}

/** 259 → "4 min 19 sec", 45 → "45 sec", 3750 → "1 h 2 min 30 sec", 0 → "0 sec". */
export function durationText(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h} h ${m} min ${s} sec`;
  return m ? `${m} min ${s} sec` : `${s} sec`;
}
