import { AlarmClock, Flag, Repeat } from "lucide-react";
import { MultiCombobox } from "@/components/ui/multi-combobox";
import { useTaskPeople } from "@/hooks/use-tasks";
import { dueText, initials, isOpen, priorityOf, statusOf } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { TASK_COLORS, type ApiTask, type ApiTaskLabel, type TaskColor, type TaskPerson, type TaskPriority, type TaskStatus } from "@/types/tasks";

export function StatusPill({ status, className }: { status: TaskStatus; className?: string }) {
  const s = statusOf(status);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", s.tone, className)}>
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {s.label}
    </span>
  );
}

export function PriorityFlag({ priority, withLabel = false }: { priority: TaskPriority; withLabel?: boolean }) {
  const p = priorityOf(priority);
  if (!withLabel && priority === "normal") return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-medium", p.flag)} title={p.label}>
      <Flag className="size-3.5 fill-current" />
      {withLabel && p.label}
    </span>
  );
}

/** "Today 3:00 PM" in red when late, amber today. */
export function DueChip({ task, className }: { task: Pick<ApiTask, "due_date" | "due_time" | "status" | "is_overdue" | "repeat" | "remind_at">; className?: string }) {
  const text = dueText(task);
  if (!text && task.repeat === "none") return null;
  const open = isOpen(task);
  const late = open && task.is_overdue;
  const today = open && !late && text.startsWith("Today");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap",
        late ? "font-medium text-red-600" : today ? "font-medium text-amber-700" : "text-muted-foreground",
        className,
      )}
    >
      {text}
      {task.repeat !== "none" && <Repeat className="size-3" aria-label="Repeats" />}
      {task.remind_at && open && <AlarmClock className="size-3" aria-label="Reminder set" />}
    </span>
  );
}

const AVATAR_TONES = ["bg-sky-600", "bg-violet-600", "bg-emerald-600", "bg-amber-600", "bg-pink-600", "bg-teal-600", "bg-orange-600", "bg-blue-600"];

export function Avatar({ person, size = "sm" }: { person: TaskPerson; size?: "sm" | "md" }) {
  return (
    <span
      title={person.name}
      className={cn(
        "ring-card inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2",
        AVATAR_TONES[person.id % AVATAR_TONES.length],
        size === "sm" ? "size-6 text-[10px]" : "size-8 text-xs",
      )}
    >
      {initials(person.name)}
    </span>
  );
}

export function Avatars({ people, max = 3 }: { people: TaskPerson[]; max?: number }) {
  if (people.length === 0) return null;
  const shown = people.slice(0, max);
  return (
    <span className="flex -space-x-1.5" title={people.map((p) => p.name).join(", ")}>
      {shown.map((p) => (
        <Avatar key={p.id} person={p} />
      ))}
      {people.length > max && (
        <span className="bg-muted text-muted-foreground ring-card inline-flex size-6 items-center justify-center rounded-full text-[10px] font-semibold ring-2">
          +{people.length - max}
        </span>
      )}
    </span>
  );
}

export function ColorDot({ color, className }: { color: TaskColor | null | undefined; className?: string }) {
  return <span className={cn("size-2 shrink-0 rounded-full", TASK_COLORS[color ?? "slate"].dot, className)} />;
}

export function LabelChip({ label }: { label: Pick<ApiTaskLabel, "name" | "color"> }) {
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", TASK_COLORS[label.color].chip)}>{label.name}</span>;
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("bg-muted block h-1.5 overflow-hidden rounded-full", className)}>
      <span
        className={cn("block h-full rounded-full transition-all", value >= 100 ? "bg-emerald-500" : "bg-sky-500")}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </span>
  );
}

/** Pick people (assignees, watchers) from everyone active. */
export function PeoplePicker({
  value,
  onChange,
  placeholder = "No one",
  exclude = [],
  disabled,
}: {
  value: number[];
  onChange: (ids: number[]) => void;
  placeholder?: string;
  exclude?: number[];
  disabled?: boolean;
}) {
  const q = useTaskPeople();
  const people = (q.data ?? []).filter((p) => !exclude.includes(p.id) || value.includes(p.id));
  return (
    <MultiCombobox
      values={value.map(String)}
      onChange={(v) => onChange(v.map(Number))}
      options={people.map((p) => ({ value: String(p.id), label: p.name }))}
      placeholder={placeholder}
      searchPlaceholder="Search people…"
      emptyText="No one found."
      disabled={disabled}
    />
  );
}
