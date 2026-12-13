import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Chip } from "@/components/chips";
import { TimeSelect } from "@/components/time-select";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSaveLabel, useTaskBuckets, useTaskLabels } from "@/hooks/use-tasks";
import { nepalToday } from "@/lib/leads-format";
import { addDays, nepalDateTime, nextWeekday, reminderText, splitNepal } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { TASK_COLOR_NAMES, TASK_COLORS, TASK_PRIORITIES, TASK_REPEATS, type TaskPriority, type TaskRepeat } from "@/types/tasks";
import { ColorDot } from "./parts";

/** Today, Tomorrow, Next week or a date, and a time if it has one. */
export function DuePicker({
  date,
  time,
  onChange,
  disabled,
}: {
  date: string | null;
  time: string | null;
  onChange: (date: string | null, time: string | null) => void;
  disabled?: boolean;
}) {
  const today = nepalToday();
  const chips = [
    { label: "Today", value: today },
    { label: "Tomorrow", value: addDays(today, 1) },
    { label: "Next week", value: nextWeekday(1) },
  ];
  const hhmm = time ? time.slice(0, 5) : "";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {chips.map((c) => (
          <Chip key={c.label} active={date === c.value} disabled={disabled} onClick={() => onChange(c.value, time)}>
            {c.label}
          </Chip>
        ))}
        <Chip active={!date} disabled={disabled} onClick={() => onChange(null, null)}>
          No date
        </Chip>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Due date"
          value={date ?? ""}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value || null, e.target.value ? time : null)}
          className="w-44"
        />
        {date && (
          <div className="flex items-center gap-1">
            <div className="w-36">
              <TimeSelect value={hhmm} onChange={(v) => onChange(date, v)} placeholder="Any time" />
            </div>
            {time && (
              <button
                type="button"
                aria-label="No time"
                className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-1"
                onClick={() => onChange(date, null)}
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** When to be reminded: chips worked out from the due date, or a time picked. */
export function ReminderPicker({
  value,
  due,
  onChange,
  disabled,
}: {
  value: string | null;
  due: { date: string | null; time: string | null };
  onChange: (iso: string | null) => void;
  disabled?: boolean;
}) {
  const now = Date.now();
  const today = nepalToday();
  const options: { label: string; iso: string }[] = [];
  const inHour = splitNepal(new Date(now + 60 * 60_000).toISOString());
  options.push({ label: "In 1 hour", iso: nepalDateTime(inHour.date, inHour.time) });
  options.push({ label: "Tomorrow 9 AM", iso: nepalDateTime(addDays(today, 1), "09:00") });
  if (due.date && due.time) {
    const at = nepalDateTime(due.date, due.time.slice(0, 5));
    const before = splitNepal(new Date(new Date(at).getTime() - 60 * 60_000).toISOString());
    options.push({ label: "1 hour before", iso: nepalDateTime(before.date, before.time) });
    options.push({ label: "At the due time", iso: at });
  } else if (due.date) {
    options.push({ label: "Due day 9 AM", iso: nepalDateTime(due.date, "09:00") });
  }
  const ahead = options.filter((o) => new Date(o.iso).getTime() > now);
  const picked = splitNepal(value);
  const same = (a: string, b: string) => new Date(a).getTime() === new Date(b).getTime();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        <Chip active={!value} disabled={disabled} onClick={() => onChange(null)}>
          None
        </Chip>
        {ahead.map((o) => (
          <Chip key={o.label} active={!!value && same(value, o.iso)} disabled={disabled} onClick={() => onChange(o.iso)}>
            {o.label}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Reminder date"
          value={picked.date}
          min={today}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value ? nepalDateTime(e.target.value, picked.time || "09:00") : null)}
          className="w-44"
        />
        {value && (
          <div className="w-36">
            <TimeSelect value={picked.time} onChange={(t) => onChange(nepalDateTime(picked.date, t))} />
          </div>
        )}
        {value && <span className="text-muted-foreground text-xs">{reminderText(value)}</span>}
      </div>
    </div>
  );
}

export function PriorityChips({ value, onChange, disabled }: { value: TaskPriority; onChange: (v: TaskPriority) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TASK_PRIORITIES.map((p) => (
        <Chip key={p.value} active={value === p.value} disabled={disabled} onClick={() => onChange(p.value)}>
          <span className={cn("size-2 rounded-full", p.value === "urgent" ? "bg-red-500" : p.value === "high" ? "bg-orange-500" : p.value === "normal" ? "bg-slate-400" : "bg-slate-200")} />
          {p.label}
        </Chip>
      ))}
    </div>
  );
}

export function RepeatSelect({ value, onChange, disabled }: { value: TaskRepeat; onChange: (v: TaskRepeat) => void; disabled?: boolean }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as TaskRepeat)} disabled={disabled}>
      <SelectTrigger aria-label="Repeat">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_REPEATS.map((r) => (
          <SelectItem key={r.value} value={r.value}>
            {r.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function BucketSelect({ value, onChange, disabled }: { value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  const q = useTaskBuckets(true);
  const buckets = (q.data ?? []).filter((b) => !b.is_archived || b.id === value);
  return (
    <Select value={value != null ? String(value) : "none"} onValueChange={(v) => onChange(v === "none" ? null : Number(v))} disabled={disabled}>
      <SelectTrigger aria-label="Bucket">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">No bucket</SelectItem>
        {buckets.map((b) => (
          <SelectItem key={b.id} value={String(b.id)}>
            <span className="flex items-center gap-2">
              <ColorDot color={b.color} />
              {b.name}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Tap labels on or off; a new one can be made here. */
export function LabelsPicker({ value, onChange, disabled }: { value: number[]; onChange: (ids: number[]) => void; disabled?: boolean }) {
  const q = useTaskLabels();
  const save = useSaveLabel();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const labels = q.data ?? [];

  function add() {
    const n = name.trim();
    if (!n) return;
    const existing = labels.find((l) => l.name.toLowerCase() === n.toLowerCase());
    if (existing) {
      if (!value.includes(existing.id)) onChange([...value, existing.id]);
      setName("");
      setAdding(false);
      return;
    }
    const color = TASK_COLOR_NAMES[labels.length % TASK_COLOR_NAMES.length];
    save.mutate(
      { body: { name: n, color } },
      {
        onSuccess: (l) => {
          onChange([...value, l.id]);
          setName("");
          setAdding(false);
        },
      },
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {labels.map((l) => {
        const on = value.includes(l.id);
        return (
          <button
            key={l.id}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(on ? value.filter((x) => x !== l.id) : [...value, l.id])}
            className={cn(
              "cursor-pointer rounded px-2 py-1 text-xs font-medium transition-opacity disabled:cursor-not-allowed",
              TASK_COLORS[l.color].chip,
              on ? "ring-foreground/40 ring-1" : "opacity-50 hover:opacity-80",
            )}
          >
            {l.name}
          </button>
        );
      })}
      {!disabled &&
        (adding ? (
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
              if (e.key === "Escape") setAdding(false);
            }}
            onBlur={() => (name.trim() ? add() : setAdding(false))}
            placeholder="Label name"
            className="h-7 w-36 text-xs"
          />
        ) : (
          <Chip onClick={() => setAdding(true)}>
            <Plus /> Label
          </Chip>
        ))}
    </div>
  );
}
