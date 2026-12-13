import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useTaskChecklist, useTaskPart } from "@/hooks/use-tasks";
import { cn } from "@/lib/utils";
import { tasksService } from "@/services/tasks.service";
import type { ApiChecklistItem } from "@/types/tasks";
import { ProgressBar } from "./parts";

/** The task's steps: tick, rename, move, remove and add. Ticking moves the progress. */
export function TaskChecklist({ taskId, canUpdate }: { taskId: number; canUpdate: boolean }) {
  const q = useTaskChecklist(taskId);
  const items = q.data ?? [];
  const [text, setText] = useState("");
  const add = useTaskPart(taskId, (t: string) => tasksService.addItem(taskId, t), "Could not add the step");
  const update = useTaskPart(
    taskId,
    ({ id, body }: { id: number; body: Partial<Pick<ApiChecklistItem, "text" | "is_done">> }) => tasksService.updateItem(taskId, id, body),
    "Could not save the step",
  );
  const remove = useTaskPart(taskId, (id: number) => tasksService.removeItem(taskId, id), "Could not remove the step");
  const reorder = useTaskPart(taskId, (ids: number[]) => tasksService.reorderItems(taskId, ids), "Could not move the step");
  const done = items.filter((i) => i.is_done).length;

  function submit() {
    const t = text.trim();
    if (!t) return;
    add.mutate(t, { onSuccess: () => setText("") });
  }
  function move(index: number, by: number) {
    const ids = items.map((i) => i.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id);
    reorder.mutate(ids);
  }

  return (
    <section className="space-y-2">
      <div className="flex items-center gap-3">
        <h3 className="font-headline text-sm font-semibold">Checklist</h3>
        {items.length > 0 && (
          <>
            <span className="text-muted-foreground text-xs tabular-nums">
              {done}/{items.length}
            </span>
            <ProgressBar value={(done / items.length) * 100} className="max-w-40 flex-1" />
          </>
        )}
      </div>
      {items.length > 0 && (
        <ul className="space-y-0.5">
          {items.map((item, i) => (
            <Step
              key={item.id}
              item={item}
              canUpdate={canUpdate}
              first={i === 0}
              last={i === items.length - 1}
              onToggle={(on) => update.mutate({ id: item.id, body: { is_done: on } })}
              onRename={(t) => update.mutate({ id: item.id, body: { text: t } })}
              onRemove={() => remove.mutate(item.id)}
              onMove={(by) => move(i, by)}
            />
          ))}
        </ul>
      )}
      {canUpdate && (
        <div className="flex items-center gap-2">
          <Plus className="text-muted-foreground size-4 shrink-0" />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Add a step"
            aria-label="Add a step"
            className="h-8 border-dashed"
            disabled={add.isPending}
          />
        </div>
      )}
    </section>
  );
}

function Step({
  item,
  canUpdate,
  first,
  last,
  onToggle,
  onRename,
  onRemove,
  onMove,
}: {
  item: ApiChecklistItem;
  canUpdate: boolean;
  first: boolean;
  last: boolean;
  onToggle: (on: boolean) => void;
  onRename: (t: string) => void;
  onRemove: () => void;
  onMove: (by: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.text);

  function save() {
    setEditing(false);
    const t = text.trim();
    if (t && t !== item.text) onRename(t);
    else setText(item.text);
  }

  return (
    <li className="group hover:bg-accent/40 flex items-center gap-2 rounded-md px-1 py-1">
      <Checkbox checked={item.is_done} disabled={!canUpdate} onCheckedChange={(on) => onToggle(on === true)} aria-label={item.text} />
      {editing ? (
        <Input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            }
            if (e.key === "Escape") {
              setText(item.text);
              setEditing(false);
            }
          }}
          className="h-7 flex-1 text-sm"
        />
      ) : (
        <button
          type="button"
          disabled={!canUpdate}
          onClick={() => setEditing(true)}
          className={cn("min-w-0 flex-1 text-left text-sm enabled:cursor-text", item.is_done && "text-muted-foreground line-through")}
          title={item.is_done && item.done_by_name ? `Done by ${item.done_by_name}` : undefined}
        >
          {item.text}
        </button>
      )}
      {canUpdate && !editing && (
        <span className="flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
          <IconButton label="Move up" disabled={first} onClick={() => onMove(-1)}>
            <ArrowUp />
          </IconButton>
          <IconButton label="Move down" disabled={last} onClick={() => onMove(1)}>
            <ArrowDown />
          </IconButton>
          <IconButton label="Remove" onClick={onRemove}>
            <X />
          </IconButton>
        </span>
      )}
    </li>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-1 disabled:opacity-30 [&_svg]:size-3.5"
    >
      {children}
    </button>
  );
}
