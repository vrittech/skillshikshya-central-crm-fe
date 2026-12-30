/**
 * Parse the same duration formats as the call API. A bare integer is seconds.
 * Dot and colon separate minutes from seconds, and seconds can overflow.
 */
export function parseCallTime(text: string): number | null {
  const value = text.trim().toLowerCase();
  if (!value) return 0;

  let total: number;
  if (value.includes(":")) {
    const parts = value.split(":").map((part) => part.trim());
    if ((parts.length !== 2 && parts.length !== 3) || parts.some((part) => !/^\d+$/.test(part))) return null;
    total = parts.reduce((sum, part) => sum * 60 + Number(part), 0);
  } else if (value.includes(".")) {
    const match = /^(\d+)\.(\d+)$/.exec(value);
    if (!match) return null;
    // The API takes at most two digits after the dot.
    total = Number(match[1]) * 60 + Number(match[2].slice(0, 2));
  } else if (value.includes("m") || value.includes("s")) {
    const match = /^(\d*)m(\d*)s$/.exec(value);
    if (!match) return null;
    total = Number(match[1] || 0) * 60 + Number(match[2] || 0);
  } else {
    if (!/^\d+$/.test(value)) return null;
    total = Number(value);
  }
  return Number.isSafeInteger(total) && total <= 2147483647 ? total : null;
}
