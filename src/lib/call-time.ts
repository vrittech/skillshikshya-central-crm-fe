/**
 * A call's length as typed, in seconds. Minutes, then seconds after a dot,
 * colon or comma, the way the backend reads duration_input:
 *   "5" → 5 min, "0.7" → 7 sec, "1.5" / "1:5" / "1,5" → 1 min 5 sec,
 *   "1.30" → 1 min 30 sec, "1.05" → 1 min 5 sec, ":45" → 45 sec.
 * Empty is 0. null when it can't be read (letters, or 60 seconds or more).
 */
export function parseCallTime(text: string): number | null {
  const typed = text.trim();
  if (!typed) return 0;
  const match = /^(\d{0,3})\s*(?:[.:,]\s*(\d{0,2}))?$/.exec(typed);
  if (!match || !/\d/.test(typed)) return null;
  const minutes = Number(match[1] || 0);
  const seconds = Number(match[2] || 0);
  if (seconds > 59) return null;
  return minutes * 60 + seconds;
}

/**
 * Mirrors backend parse_duration_to_seconds (apps/callminutes/utils.py).
 * Accepted: "4:19", "4.19", "04:19", "4m19s", "259", "4:19:30", "4.5" (4 min 05 sec),
 * overflow carries ("7:89" -> 8 min 29 sec). Empty => 0. Invalid => null.
 */
export function parseDurationToSeconds(input: string): number | null {
  const s = input.trim().toLowerCase();
  if (!s) return 0;

  // H:M:S or M:S (overflow carries)
  if (s.includes(":")) {
    const parts = s.split(":");
    if (parts.length === 2) {
      const minutes = Number(parts[0]);
      const seconds = Number(parts[1]);
      if (!Number.isInteger(minutes) || !Number.isInteger(seconds) || parts[0] === "" || parts[1] === "" || minutes < 0 || seconds < 0) return null;
      return minutes * 60 + seconds;
    }
    if (parts.length === 3) {
      const hours = Number(parts[0]);
      const minutes = Number(parts[1]);
      const seconds = Number(parts[2]);
      if ([hours, minutes, seconds].some((n) => !Number.isInteger(n) || n < 0) || parts.some((p) => p === "")) return null;
      return hours * 3600 + minutes * 60 + seconds;
    }
    return null;
  }

  // M.SS format (dot as MM.SS, not decimal minutes). Overflow carries.
  if (s.includes(".")) {
    const parts = s.split(".");
    if (parts.length !== 2) return null;
    const minutes = Number(parts[0]);
    const secPart = parts[1].slice(0, 2).padStart(2, "0");
    const seconds = Number(secPart);
    if (!Number.isInteger(minutes) || !Number.isInteger(seconds) || parts[0] === "" || parts[1] === "" || minutes < 0 || seconds < 0) return null;
    if (!/^\d+$/.test(parts[1])) return null;
    return minutes * 60 + seconds;
  }

  // MmSs format (e.g. "4m19s"); overflow carries
  if (s.includes("m") && s.includes("s")) {
    const mIndex = s.indexOf("m");
    const sIndex = s.indexOf("s");
    if (mIndex < sIndex) {
      const minutesPart = s.slice(0, mIndex);
      const secondsPart = s.slice(mIndex + 1, sIndex);
      const minutes = minutesPart === "" ? 0 : Number(minutesPart);
      const seconds = secondsPart === "" ? 0 : Number(secondsPart);
      if (Number.isInteger(minutes) && Number.isInteger(seconds) && minutes >= 0 && seconds >= 0) {
        return minutes * 60 + seconds;
      }
    }
    return null;
  }

  // Raw seconds (integer)
  if (/^\d+$/.test(s)) {
    return Number(s);
  }

  return null;
}

/** Human preview like "4 min 19 sec" for a duration in seconds. */
export function formatDurationPreview(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} hr`);
  if (minutes > 0 || hours > 0) parts.push(`${minutes} min`);
  parts.push(`${seconds} sec`);
  return parts.join(" ");
}
