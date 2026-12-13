import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateTask } from "@/hooks/use-tasks";
import { cn } from "@/lib/utils";
import type { ApiTask, TaskInput } from "@/types/tasks";
import { BucketSelect, DuePicker, LabelsPicker, PriorityChips, ReminderPicker, RepeatSelect } from "./fields";
import { PeoplePicker } from "./parts";

export interface TaskPreset {
  title?: string;
  lead?: { id: number; name: string } | null;
  bucket?: number | null;
  assignees?: number[];
  due_date?: string | null;
}

const EMPTY: TaskInput = {
  title: "",
  description: "",
  status: "todo",
  priority: "normal",
  progress: 0,
  start_date: null,
  due_date: null,
  due_time: null,
  remind_at: null,
  repeat: "none",
  bucket: null,
  labels: [],
  assignees: [],
  watchers: [],
  lead: null,
};

/** A new task: who does it, by when, how important, and the rest under More. */
export function TaskDialog({
  open,
  onClose,
  preset,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  preset?: TaskPreset;
  onCreated?: (t: ApiTask) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {open && <TaskForm preset={preset ?? {}} onClose={onClose} onCreated={onCreated} />}
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({ preset, onClose, onCreated }: { preset: TaskPreset; onClose: () => void; onCreated?: (t: ApiTask) => void }) {
  const create = useCreateTask();
  const [form, setForm] = useState<TaskInput>(() => ({
    ...EMPTY,
    title: preset.title ?? "",
    lead: preset.lead?.id ?? null,
    bucket: preset.bucket ?? null,
    assignees: preset.assignees ?? [],
    due_date: preset.due_date ?? null,
  }));
  const [checklist, setChecklist] = useState("");
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof TaskInput>(key: K, v: TaskInput[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setError("");
  };

  function submit() {
    if (!form.title.trim()) {
      setError("Enter the task.");
      return;
    }
    const items = checklist
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    create.mutate(
      {
        ...form,
        title: form.title.trim(),
        description: form.description.trim(),
        due_time: form.due_date ? form.due_time : null,
        ...(items.length ? { checklist: items } : {}),
      },
      {
        onSuccess: (t) => {
          onCreated?.(t);
          onClose();
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>New task</DialogTitle>
        {preset.lead && <p className="text-muted-foreground text-sm">{preset.lead.name}</p>}
      </DialogHeader>
      <form
        id="task-form"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="task-title" required>
            Task
          </Label>
          <Input
            id="task-title"
            value={form.title}
            aria-invalid={!!error}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Send the proposal to Phoenix College"
            autoFocus
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label>Assign to</Label>
            <PeoplePicker value={form.assignees} onChange={(v) => set("assignees", v)} placeholder="Me" />
          </div>
          <div className="grid gap-2">
            <Label>Priority</Label>
            <PriorityChips value={form.priority} onChange={(v) => set("priority", v)} />
          </div>
        </div>
        <div className="grid gap-2">
          <Label>Due</Label>
          <DuePicker
            date={form.due_date}
            time={form.due_time}
            onChange={(d, t) => setForm((f) => ({ ...f, due_date: d, due_time: t }))}
          />
        </div>

        <button
          type="button"
          onClick={() => setMore((v) => !v)}
          className="text-muted-foreground hover:text-foreground flex w-fit cursor-pointer items-center gap-1 text-sm font-medium"
        >
          <ChevronDown className={cn("size-4 transition-transform", more && "rotate-180")} />
          More
        </button>
        {more && (
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="task-description">Details</Label>
              <Textarea id="task-description" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="task-checklist">Checklist</Label>
              <Textarea
                id="task-checklist"
                rows={3}
                value={checklist}
                onChange={(e) => setChecklist(e.target.value)}
                placeholder={"One step per line"}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label>Bucket</Label>
                <BucketSelect value={form.bucket} onChange={(v) => set("bucket", v)} />
              </div>
              <div className="grid gap-2">
                <Label>Repeat</Label>
                <RepeatSelect value={form.repeat} onChange={(v) => set("repeat", v)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="task-start">Starts</Label>
                <Input
                  id="task-start"
                  type="date"
                  value={form.start_date ?? ""}
                  onChange={(e) => set("start_date", e.target.value || null)}
                />
              </div>
              <div className="grid gap-2">
                <Label>Watchers</Label>
                <PeoplePicker value={form.watchers} onChange={(v) => set("watchers", v)} />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Labels</Label>
              <LabelsPicker value={form.labels} onChange={(v) => set("labels", v)} />
            </div>
            <div className="grid gap-2">
              <Label>Reminder</Label>
              <ReminderPicker
                value={form.remind_at}
                due={{ date: form.due_date, time: form.due_time }}
                onChange={(v) => set("remind_at", v)}
              />
            </div>
          </div>
        )}
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="task-form" variant="brand" loading={create.isPending} disabled={create.isPending}>
          Add task
        </Button>
      </DialogFooter>
    </>
  );
}
