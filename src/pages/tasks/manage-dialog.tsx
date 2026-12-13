import { Archive, ArchiveRestore, Check, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useDeleteBucket,
  useDeleteLabel,
  useSaveBucket,
  useSaveLabel,
  useSaveTaskPrefs,
  useTaskBuckets,
  useTaskLabels,
  useTaskPrefs,
} from "@/hooks/use-tasks";
import { cn } from "@/lib/utils";
import { TASK_COLOR_NAMES, TASK_COLORS, type ApiTaskPrefs, type TaskColor } from "@/types/tasks";

/** Buckets, labels and what you get told about. */
export function ManageDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Bucket list settings</DialogTitle>
        </DialogHeader>
        {open && (
          <Tabs defaultValue="buckets">
            <TabsList>
              <TabsTrigger value="buckets">Buckets</TabsTrigger>
              <TabsTrigger value="labels">Labels</TabsTrigger>
              <TabsTrigger value="notify">Notifications</TabsTrigger>
            </TabsList>
            <TabsContent value="buckets" className="pt-3">
              <Buckets />
            </TabsContent>
            <TabsContent value="labels" className="pt-3">
              <Labels />
            </TabsContent>
            <TabsContent value="notify" className="pt-3">
              <Prefs />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ColorPick({ value, onChange }: { value: TaskColor; onChange: (c: TaskColor) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Colour" className="hover:bg-accent cursor-pointer rounded p-1.5">
          <span className={cn("block size-3.5 rounded-full", TASK_COLORS[value].dot)} />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2" portal={false}>
        <div className="grid grid-cols-5 gap-1.5">
          {TASK_COLOR_NAMES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              onClick={() => onChange(c)}
              className={cn("flex size-6 cursor-pointer items-center justify-center rounded-full", TASK_COLORS[c].dot)}
            >
              {c === value && <Check className="size-3.5 text-white" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A name saved when you leave the box or press Enter. */
function NameInput({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value);
  const commit = () => {
    const v = text.trim();
    if (v && v !== value) onSave(v);
    else setText(value);
  };
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
      className="h-8 flex-1"
    />
  );
}

function AddRow({ placeholder, onAdd, busy }: { placeholder: string; onAdd: (name: string, done: () => void) => void; busy: boolean }) {
  const [name, setName] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onAdd(name.trim(), () => setName(""));
      }}
    >
      <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} className="h-9" />
      <Button type="submit" variant="brand" size="sm" loading={busy} disabled={!name.trim() || busy}>
        <Plus /> Add
      </Button>
    </form>
  );
}

function Buckets() {
  const q = useTaskBuckets(true);
  const save = useSaveBucket();
  const remove = useDeleteBucket();
  const rows = q.data ?? [];
  return (
    <div className="space-y-3">
      <AddRow
        placeholder="New bucket, e.g. Ilam trip"
        busy={save.isPending}
        onAdd={(name, done) =>
          save.mutate({ body: { name, color: TASK_COLOR_NAMES[(rows.length + 6) % TASK_COLOR_NAMES.length], is_archived: false } }, { onSuccess: done })
        }
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">No buckets yet.</p>
      ) : (
        <ul className="divide-border divide-y rounded-lg border">
          {rows.map((b) => (
            <li key={b.id} className={cn("flex items-center gap-2 px-2 py-1.5", b.is_archived && "opacity-60")}>
              <ColorPick value={b.color} onChange={(color) => save.mutate({ id: b.id, body: { color } })} />
              <NameInput value={b.name} onSave={(name) => save.mutate({ id: b.id, body: { name } })} />
              <span className="text-muted-foreground w-16 text-right text-xs tabular-nums">{b.open_count} open</span>
              <button
                type="button"
                aria-label={b.is_archived ? "Bring back" : "Archive"}
                title={b.is_archived ? "Bring back" : "Archive"}
                className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-1.5"
                onClick={() => save.mutate({ id: b.id, body: { is_archived: !b.is_archived } })}
              >
                {b.is_archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
              </button>
              <button
                type="button"
                aria-label="Delete"
                title="Delete"
                className="text-muted-foreground hover:text-destructive cursor-pointer rounded p-1.5"
                onClick={() => remove.mutate(b.id)}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Labels() {
  const q = useTaskLabels();
  const save = useSaveLabel();
  const remove = useDeleteLabel();
  const rows = q.data ?? [];
  return (
    <div className="space-y-3">
      <AddRow
        placeholder="New label, e.g. Proposal"
        busy={save.isPending}
        onAdd={(name, done) => save.mutate({ body: { name, color: TASK_COLOR_NAMES[rows.length % TASK_COLOR_NAMES.length] } }, { onSuccess: done })}
      />
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">No labels yet.</p>
      ) : (
        <ul className="divide-border divide-y rounded-lg border">
          {rows.map((l) => (
            <li key={l.id} className="flex items-center gap-2 px-2 py-1.5">
              <ColorPick value={l.color} onChange={(color) => save.mutate({ id: l.id, body: { name: l.name, color } })} />
              <NameInput value={l.name} onSave={(name) => save.mutate({ id: l.id, body: { name, color: l.color } })} />
              <button
                type="button"
                aria-label="Delete"
                className="text-muted-foreground hover:text-destructive cursor-pointer rounded p-1.5"
                onClick={() => remove.mutate(l.id)}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const PREFS: { key: keyof ApiTaskPrefs; label: string }[] = [
  { key: "email_on_assign", label: "Email me when I'm given a task" },
  { key: "email_on_due", label: "Email me reminders and overdue tasks" },
  { key: "daily_summary", label: "Morning summary of my day" },
];

function Prefs() {
  const q = useTaskPrefs();
  const save = useSaveTaskPrefs();
  const p = q.data;
  return (
    <ul className="space-y-3">
      {PREFS.map((x) => (
        <li key={x.key} className="flex items-center justify-between gap-3 text-sm">
          <label htmlFor={`pref-${x.key}`}>{x.label}</label>
          <Switch id={`pref-${x.key}`} checked={!!p?.[x.key]} disabled={!p} onCheckedChange={(on) => save.mutate({ [x.key]: on })} />
        </li>
      ))}
    </ul>
  );
}
