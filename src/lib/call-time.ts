
/**
 * Parse call duration using the backend's duration rules.
 *
 * Supported formats:
 * - "4:19"    -> 259 seconds
 * - "4.19"    -> 259 seconds
 * - "4m19s"   -> 259 seconds
 * - "259"     -> 259 seconds
 * - "7:89"    -> 509 seconds
 * - "4:19:30" -> 15570 seconds
 *
 * Legacy formats:
 * - "1,30" -> 1 minute 30 seconds
 * - ":45"  -> 45 seconds
 *
 * A single digit after a dot is zero-padded:
 * - "4.5" -> 245 seconds
 *
 * Empty input is 0. Invalid or negative input returns null.
 */
export function parseCallTime(text: string): number | null {
  const value = text.trim().toLowerCase();

  if (!value) return 0;

  // Hours:Minutes:Seconds or Minutes:Seconds.
  if (value.includes(":")) {
    if (value.startsWith(":") && /^:\d+$/.test(value)) {
      return Number(value.slice(1));
    }

    const parts = value.split(":");

    if (parts.length === 2 && parts.every((part) => /^\d+$/.test(part))) {
      return Number(parts[0]) * 60 + Number(parts[1]);
    }

    if (parts.length === 3 && parts.every((part) => /^\d+$/.test(part))) {
      return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
    }

    return null;
  }

  // Minutes.Seconds or Minutes,Seconds.
  if (value.includes(".") || value.includes(",")) {
    const parts = value.split(/[.,]/);

    if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
      return null;
    }

    if (parts[1].length > 2) return null;
    const seconds = Number(parts[1].padStart(2, "0"));
    return Number(parts[0]) * 60 + seconds;
  }

  // Explicit minutes and seconds.
  const explicitMatch = /^(\d*)m(\d*)s$/.exec(value);

  if (explicitMatch) {
    return Number(explicitMatch[1] || 0) * 60 + Number(explicitMatch[2] || 0);
  }

  // Plain integers represent seconds, matching the backend.
  if (/^\d+$/.test(value)) {
    return Number(value);
  }

  return null;
}
