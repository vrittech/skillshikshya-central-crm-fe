/** Bucket list helpers: Nepal days, due labels, grouping and the quick-add parser. */
import { formatDate, NEPAL_OFFSET, nepalToday, timeAgo } from "@/lib/leads-format";
import { timeLabel } from "@/lib/time-slots";
import {
  TASK_PRIORITIES,
  TASK_REPEATS,
  TASK_STATUSES,
  type ApiTask,
  type ApiTaskBucket,
  type ApiTaskLabel,
  type TaskDue,
  type TaskPerson,
  type TaskPriority,
  type TaskRepeat,
  type TaskStatus,
} from "@/types/tasks";

const DAY = 86_400_000;
const parse = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** "2026-12-13" plus n days. */
export const addDays = (iso: string, n: number) => fmt(parse(iso) + n * DAY);
/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (iso: string) => new Date(parse(iso)).getUTCDay();
/** Days from today (Nepal) to the date. */
export const daysUntil = (iso: string) => Math.round((parse(iso) - parse(nepalToday())) / DAY);

/** The next date (after today) that falls on this weekday. */
export function nextWeekday(day: number, from = nepalToday()) {
  const diff = (day - weekdayOf(from) + 7) % 7 || 7;
  return addDays(from, diff);
}

export const statusOf = (v: TaskStatus) => TASK_STATUSES.find((s) => s.value === v) ?? TASK_STATUSES[0];
export const priorityOf = (v: TaskPriority) => TASK_PRIORITIES.find((p) => p.value === v) ?? TASK_PRIORITIES[2];
export const repeatLabel = (v: TaskRepeat) => TASK_REPEATS.find((r) => r.value === v)?.label ?? "";
export const isOpen = (t: Pick<ApiTask, "status">) => t.status === "todo" || t.status === "in_progress" || t.status === "waiting";

/** "15:00:00" → "3:00 PM". */
export const taskTime = (t: string | null | undefined) => (t ? timeLabel(t.slice(0, 5)) : "");

/** When it is due, in words: "Today", "Tomorrow 3:00 PM", "Fri", "2 days late", "15 Dec 2026". */
export function dueText(t: Pick<ApiTask, "due_date" | "due_time" | "status">): string {
  if (!t.due_date) return "";
  const days = daysUntil(t.due_date);
  const time = t.due_time ? ` ${taskTime(t.due_time)}` : "";
  if (days < 0 && isOpen(t)) return days === -1 ? `Yesterday${time}` : `${-days} days late`;
  if (days === 0) return `Today${time}`;
  if (days === 1) return `Tomorrow${time}`;
  if (days > 1 && days < 7) {
    return `${new Date(parse(t.due_date)).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}${time}`;
  }
  return `${formatDate(t.due_date)}${time}`;
}

/** The list group a task falls in (the same as the backend's ?due=). */
export function dueGroup(t: Pick<ApiTask, "due_date" | "is_overdue" | "status">): TaskDue {
  if (!t.due_date) return "none";
  if (t.is_overdue && isOpen(t)) return "overdue";
  const days = daysUntil(t.due_date);
  if (days < 0) return isOpen(t) ? "overdue" : "today";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days <= 7) return "week";
  return "later";
}

/** Nepal date + time → ISO, for remind_at. */
export const nepalDateTime = (date: string, time: string) => `${date}T${time.length === 5 ? `${time}:00` : time}${NEPAL_OFFSET}`;

/** ISO → Nepal date and "HH:MM". */
export function splitNepal(iso: string | null | undefined): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const shifted = new Date(new Date(iso).getTime() + (5 * 60 + 45) * 60_000).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

/** "Fri 15 Dec, 3:00 PM" for a reminder. */
export function reminderText(iso: string | null | undefined) {
  if (!iso) return "";
  const { date, time } = splitNepal(iso);
  const days = daysUntil(date);
  const day = days === 0 ? "Today" : days === 1 ? "Tomorrow" : formatDate(date);
  return `${day}, ${timeLabel(time)}`;
}

/** "12m ago", "3h ago", "just now". */
export function ago(iso: string | null | undefined) {
  const t = timeAgo(iso ?? undefined);
  return t === "just now" || t === "—" ? t : `${t} ago`;
}

export const initials = (name: string | null | undefined) =>
  (name ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("") || "?";

/* ------------------------------------------------------------ quick add */

export interface QuickParse {
  title: string;
  priority?: TaskPriority;
  due_date?: string;
  due_time?: string;
  assignees: TaskPerson[];
  labels: ApiTaskLabel[];
  bucket?: ApiTaskBucket;
  /** What was understood, to show as chips. */
  found: string[];
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const PRIORITY_WORDS: Record<string, TaskPriority> = {
  "!urgent": "urgent",
  "!u": "urgent",
  "!!!": "urgent",
  "!high": "high",
  "!h": "high",
  "!!": "high",
  "!normal": "normal",
  "!low": "low",
  "!l": "low",
};

function parseTime(word: string): string | undefined {
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(word);
  if (!m) return undefined;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (!ap && !m[2]) return undefined; // "3" alone is not a time
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return undefined;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

const norm = (s: string) => s.toLowerCase().replace(/[-_]/g, " ").trim();

/**
 * Read a quick-add line: "Call Ramesh tomorrow 3pm !high @karisha #design +marketing".
 * Dates: today, tonight, tomorrow (tmr), a weekday (mon, next fri), next week,
 * in 3 days, 15 dec, dec 15, 2026-12-20. Times: 3pm, 3:30pm, 15:00 (also after "at").
 */
export function parseQuickAdd(
  text: string,
  { people, labels, buckets }: { people: TaskPerson[]; labels: ApiTaskLabel[]; buckets: ApiTaskBucket[] },
): QuickParse {
  const out: QuickParse = { title: "", assignees: [], labels: [], found: [] };
  const words = text.trim().split(/\s+/).filter(Boolean);
  const keep: string[] = [];
  const today = nepalToday();
  const setDate = (d: string, label: string) => {
    out.due_date = d;
    out.found.push(label);
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const lw = w.toLowerCase().replace(/[,.]$/, "");
    const next = words[i + 1]?.toLowerCase().replace(/[,.]$/, "");

    if (PRIORITY_WORDS[lw]) {
      out.priority = PRIORITY_WORDS[lw];
      out.found.push(priorityOf(out.priority).label);
      continue;
    }
    if (lw.startsWith("@") && lw.length > 1) {
      const key = norm(lw.slice(1));
      const person =
        people.find((p) => norm(p.name) === key) ??
        people.find((p) => norm(p.name).split(" ")[0] === key) ??
        people.find((p) => norm(p.name).startsWith(key));
      if (person) {
        if (!out.assignees.some((p) => p.id === person.id)) out.assignees.push(person);
        out.found.push(person.name);
        continue;
      }
    }
    if (lw.startsWith("#") && lw.length > 1) {
      const key = norm(lw.slice(1));
      const label = labels.find((l) => norm(l.name) === key) ?? labels.find((l) => norm(l.name).startsWith(key));
      if (label) {
        if (!out.labels.some((l) => l.id === label.id)) out.labels.push(label);
        out.found.push(`#${label.name}`);
        continue;
      }
    }
    if (lw.startsWith("+") && lw.length > 1) {
      const key = norm(lw.slice(1));
      const bucket = buckets.find((b) => norm(b.name) === key) ?? buckets.find((b) => norm(b.name).startsWith(key));
      if (bucket) {
        out.bucket = bucket;
        out.found.push(bucket.name);
        continue;
      }
    }
    if (lw === "today" || lw === "tonight") {
      setDate(today, "Today");
      if (lw === "tonight" && !out.due_time) out.due_time = "20:00";
      continue;
    }
    if (lw === "tomorrow" || lw === "tmr" || lw === "tmrw") {
      setDate(addDays(today, 1), "Tomorrow");
      continue;
    }
    if (lw === "next" && next === "week") {
      setDate(nextWeekday(1), "Next week");
      i++;
      continue;
    }
    const dayWord = lw === "next" && next ? next : lw;
    const wd = WEEKDAYS.findIndex((d) => dayWord.startsWith(d) && dayWord.length <= 9 && /^[a-z]+$/.test(dayWord));
    if (wd >= 0 && (dayWord.length === 3 || dayWord.endsWith("day") || dayWord === "tues" || dayWord === "thurs")) {
      const date = nextWeekday(wd);
      setDate(lw === "next" ? (daysUntil(date) < 7 ? addDays(date, 7) : date) : date, WEEKDAYS[wd][0].toUpperCase() + WEEKDAYS[wd].slice(1));
      if (lw === "next") i++;
      continue;
    }
    if (lw === "in" && next && /^\d+$/.test(next) && /^(day|days|week|weeks)$/.test(words[i + 2]?.toLowerCase() ?? "")) {
      const n = Number(next) * (words[i + 2].toLowerCase().startsWith("week") ? 7 : 1);
      setDate(addDays(today, n), `In ${next} ${words[i + 2].toLowerCase()}`);
      i += 2;
      continue;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(lw)) {
      setDate(lw, formatDate(lw));
      continue;
    }
    // "15 dec" / "dec 15"
    const monthIdx = (s?: string) => (s ? MONTHS.findIndex((m) => s.startsWith(m) && /^[a-z]+$/.test(s)) : -1);
    if (/^\d{1,2}$/.test(lw) && monthIdx(next) >= 0) {
      const date = monthDate(Number(lw), monthIdx(next), today);
      if (date) {
        setDate(date, formatDate(date));
        i++;
        continue;
      }
    }
    if (monthIdx(lw) >= 0 && next && /^\d{1,2}$/.test(next)) {
      const date = monthDate(Number(next), monthIdx(lw), today);
      if (date) {
        setDate(date, formatDate(date));
        i++;
        continue;
      }
    }
    if (lw === "at" && next && parseTime(next)) {
      out.due_time = parseTime(next);
      out.found.push(timeLabel(out.due_time as string));
      i++;
      continue;
    }
    const time = parseTime(lw);
    if (time && (/am|pm/i.test(lw) || lw.includes(":"))) {
      out.due_time = time;
      out.found.push(timeLabel(time));
      continue;
    }
    keep.push(w);
  }
  // A time with no day: today.
  if (out.due_time && !out.due_date) out.due_date = today;
  out.title = keep.join(" ");
  return out;
}

/** The next time this day and month come round (this year, or next year if passed). */
function monthDate(day: number, month: number, today: string): string | undefined {
  if (day < 1 || day > 31) return undefined;
  const year = Number(today.slice(0, 4));
  for (const y of [year, year + 1]) {
    const iso = `${y}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!isNaN(parse(iso)) && fmt(parse(iso)) === iso && iso >= today) return iso;
  }
  return undefined;
}
