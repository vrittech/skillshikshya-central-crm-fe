import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";

const CLOCK = /^(?:(\d+):)?(\d+):(\d+)$/; // 4:19 or 1:02:30
const DOTTED = /^(\d+)\.(\d*)$/; // 4.19
const SUFFIXED = /^(\d*)\s*m\s*(\d+)\s*s$/; // 4m19s
const PLAIN_SECONDS = /^\d+$/; // 259
const MAX_SECONDS = 24 * 60 * 60;

/**
 * A call's length as typed, in seconds; 0 when empty, null when it can't be read or is over 24 hours.
 * Mirrors parse_duration_to_seconds in the backend (apps/callminutes/utils.py),
 * which decides what is charged, so the preview always shows what will be saved:
 *   "4:19", "4.19", "4m19s" and "259" → 259, "1:02:30" → 3750.
 *   "4.5" → 245: the part after the dot is seconds, not a fraction of a minute.
 *   "7:89" → 509: seconds over 59 carry into the minutes.
 */
export function parseCallTime(text: string): number | null {
  const seconds = readCallTime(text);
  return seconds != null && seconds <= MAX_SECONDS ? seconds : null;
}

function readCallTime(text: string): number | null {
  const typed = text.trim().toLowerCase();
  if (!typed) return 0;

  const clock = CLOCK.exec(typed);
  if (clock) return Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);

  const dotted = DOTTED.exec(typed);
  if (dotted) return Number(dotted[1]) * 60 + Number(dotted[2].slice(0, 2));

  const suffixed = SUFFIXED.exec(typed);
  if (suffixed) return Number(suffixed[1]) * 60 + Number(suffixed[2]);

  return PLAIN_SECONDS.test(typed) ? Number(typed) : null;
}

/** What the server says is wrong with a call's length, or that the balance doesn't cover it. */
export function callTimeErrorOf(error: unknown): string | undefined {
  const fields = fieldErrorsOf(error);
  return (
    fields.duration_input ??
    fields.duration_seconds ??
    fields.talk_seconds ??
    /insufficient call minutes.*/i.exec(apiErrorMessage(error))?.[0]
  );
}
