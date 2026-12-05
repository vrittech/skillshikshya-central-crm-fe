import { splitFollowUp } from "@/lib/leads-format";

const DAY_MS = 24 * 60 * 60_000;
/** The office's day off. */
const SATURDAY = 6;

/** A YYYY-MM-DD day; a Saturday becomes the Sunday after it. */
export function skipSaturday(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  if (isNaN(day.getTime()) || day.getUTCDay() !== SATURDAY) return date;
  return new Date(day.getTime() + DAY_MS).toISOString().slice(0, 10);
}

/** The Nepal day `days` from today, as YYYY-MM-DD, for a follow-up: a Saturday moves to Sunday. */
export function dayFromNow(days: number) {
  return skipSaturday(splitFollowUp(new Date(Date.now() + days * DAY_MS).toISOString()).date);
}

/** "Tomorrow", or "Sunday" when tomorrow is a Saturday. */
export function tomorrowLabel() {
  const tomorrow = splitFollowUp(new Date(Date.now() + DAY_MS).toISOString()).date;
  return skipSaturday(tomorrow) === tomorrow ? "Tomorrow" : "Sunday";
}

/** Nepal date and time (HH:MM) `minutes` from now; negative is in the past. */
export function minutesFromNow(minutes: number) {
  return splitFollowUp(new Date(Date.now() + minutes * 60_000).toISOString());
}

/** The days people pick most for a follow-up. */
export const DAY_CHIPS = [{ label: tomorrowLabel, days: 1 }];

/** Office hours, every two hours. */
export const TIME_CHIPS = [
  { label: "10 AM", time: "10:00" },
  { label: "12 PM", time: "12:00" },
  { label: "2 PM", time: "14:00" },
  { label: "4 PM", time: "16:00" },
  { label: "6 PM", time: "18:00" },
];

/** Common next steps after a call; a tap fills the field. */
export const NEXT_ACTIONS = [
  "Call back",
  "Send fee details",
  "Send course details",
  "Invite to the office",
  "Book a demo class",
];

/** Common reasons for a follow-up; a tap fills the field. */
export const FOLLOW_UP_PURPOSES = [
  "Call back",
  "Discuss the fee",
  "Send course details",
  "Office visit",
  "Payment reminder",
];
