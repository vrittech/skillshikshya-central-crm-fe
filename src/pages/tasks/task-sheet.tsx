import { useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Copy, Eye, EyeOff, Link2, MoreHorizontal, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useWorkspace } from "@/context/workspace";
import { useDeleteTask, useDuplicateTask, useTask, useUpdateTask } from "@/hooks/use-tasks";
import { formatDate, formatDateTime } from "@/lib/leads-format";
import { ago, isOpen, reminderText, repeatLabel } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { TASK_STATUSES, type ApiTask, type TaskInput } from "@/types/tasks";
import { BucketSelect, DuePicker, LabelsPicker, PriorityChips, ReminderPicker, RepeatSelect } from "./fields";
import { Avatar, ColorDot, DueChip, LabelChip, PeoplePicker, PriorityFlag, ProgressBar, StatusPill } from "./parts";
import { TaskActivity } from "./task-activity";
import { TaskChecklist } from "./task-checklist";

/** One task, everything about it, in the side panel. */
export function TaskSheet({ taskId, onClose }: { taskId: number | null; onClose: () => void }) {
  return (
    <Sheet open={taskId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {taskId != null && <TaskPanel key={taskId} id={taskId} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-start gap-3 py-1.5">
      <dt className="text-muted-foreground pt-1.5 text-xs font-medium">{label}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

/** A value that opens a picker in a popover when it can be changed. */
function PopField({ text, empty, disabled, children }: { text: React.ReactNode; empty: string; disabled: boolean; children: React.ReactNode }) {
  if (disabled) return <span className="inline-block pt-1.5">{text || <span className="text-muted-foreground">{empty}</span>}</span>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="hover:bg-accent/60 -mx-2 cursor-pointer rounded-md px-2 py-1.5 text-left">
          {text || <span className="text-muted-foreground">{empty}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-3" portal={false}>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function TaskPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const qc = useQueryClient();
  const q = useTask(id);
  const update = useUpdateTask();
  const remove = useDeleteTask();
  const duplicate = useDuplicateTask();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const t = q.data;

  // Opening it marks it seen (the backend does that on the read): refresh the badge and lists.
  const assignee = t?.my_role === "assignee";
  useEffect(() => {
    if (assignee) void qc.invalidateQueries({ queryKey: ["tasks"] });
  }, [assignee, id, qc]);

  if (q.isError) {
    return (
      <div className="p-6">
        <SheetTitle>Task</SheetTitle>
        <p className="text-muted-foreground mt-2 text-sm">This task was deleted, or it isn't shared with you.</p>
      </div>
    );
  }
  if (!t) {
    return (
      <div className="space-y-3 p-5">
        <SheetTitle className="sr-only">Task</SheetTitle>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const save = (body: Partial<TaskInput>, quiet = true) => update.mutate({ id: t.id, body, quiet });
  const canEdit = t.can_edit;
  const canUpdate = t.can_update;
  const watching = !!user && t.watchers.some((w) => w.id === user.id);
  const hasChecklist = t.checklist_total > 0;
  const leadHref = t.lead
    ? `/leads/${t.lead}${t.lead_workspace && t.lead_workspace !== workspace?.slug ? `?workspace=${t.lead_workspace}` : ""}`
    : null;

  function copyLink() {
    void navigator.clipboard.writeText(`${window.location.origin}/tasks?task=${t?.id}`);
    toast.success("Link copied");
  }

  return (
    <>
      <SheetHeader className="space-y-3 pr-14">
        <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          {t.bucket_name && (
            <span className="flex items-center gap-1.5">
              <ColorDot color={t.bucket_color} />
              {t.bucket_name}
            </span>
          )}
          {leadHref && (
            <Link to={leadHref} onClick={onClose} className="flex items-center gap-1 hover:underline">
              <Building2 className="size-3.5" />
              {t.lead_name}
              {t.lead_workspace_name && t.lead_workspace !== workspace?.slug && <span>· {t.lead_workspace_name}</span>}
            </Link>
          )}
          <span title={formatDateTime(t.created_at)}>
            Added by {t.created_by_name ?? "someone"} · {ago(t.created_at)}
          </span>
        </div>
        <TitleField task={t} onSave={(title) => save({ title })} />
        <div className="flex flex-wrap items-center gap-2">
          {isOpen(t) ? (
            canUpdate && (
              <Button size="sm" variant="brand" onClick={() => save({ status: "done" }, false)} loading={update.isPending && update.variables?.body.status === "done"}>
                <CheckCircle2 /> Mark done
              </Button>
            )
          ) : (
            <>
              <StatusPill status={t.status} />
              {t.completed_at && (
                <span className="text-muted-foreground text-xs">
                  {t.completed_by_name ? `by ${t.completed_by_name} ` : ""}
                  {ago(t.completed_at)}
                </span>
              )}
              {canUpdate && (
                <Button size="sm" variant="outline" onClick={() => save({ status: "todo" }, false)}>
                  <RotateCcw /> Reopen
                </Button>
              )}
            </>
          )}
          {isOpen(t) && (
            <div className="bg-muted flex rounded-full p-0.5" role="radiogroup" aria-label="Status">
              {TASK_STATUSES.filter((s) => s.value !== "done").map((s) => (
                <button
                  key={s.value}
                  type="button"
                  role="radio"
                  aria-checked={t.status === s.value}
                  disabled={!canUpdate}
                  onClick={() => t.status !== s.value && save({ status: s.value })}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium enabled:cursor-pointer",
                    t.status === s.value ? "bg-card shadow-sm" : "text-muted-foreground enabled:hover:text-foreground",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <div className="ml-auto flex items-center gap-1">
            {user && t.my_role !== "assignee" && t.my_role !== "creator" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  save(
                    { watchers: watching ? t.watchers.filter((w) => w.id !== user.id).map((w) => w.id) : [...t.watchers.map((w) => w.id), user.id] },
                    false,
                  )
                }
              >
                {watching ? <EyeOff /> : <Eye />} {watching ? "Stop watching" : "Watch"}
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="icon" variant="ghost" className="size-8" aria-label="More">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={copyLink}>
                  <Link2 /> Copy link
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => duplicate.mutate(t.id)}>
                  <Copy /> Make a copy
                </DropdownMenuItem>
                {canEdit && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </SheetHeader>

      <SheetBody className="space-y-6">
        <dl className="divide-border/60 divide-y">
          <Row label="Assigned to">
            {canEdit ? (
              <PeoplePicker value={t.assignees.map((a) => a.id)} onChange={(ids) => save({ assignees: ids }, false)} placeholder="Only me" />
            ) : t.assignees.length ? (
              <span className="flex flex-wrap gap-2 pt-1">
                {t.assignees.map((a) => (
                  <span key={a.id} className="flex items-center gap-1.5">
                    <Avatar person={a} />
                    {a.name}
                  </span>
                ))}
              </span>
            ) : (
              <span className="text-muted-foreground inline-block pt-1.5">{t.created_by_name}</span>
            )}
          </Row>
          <Row label="Due">
            <PopField text={t.due_date ? <DueChip task={t} className="text-sm" /> : null} empty="No date" disabled={!canEdit}>
              <DuePicker date={t.due_date} time={t.due_time} onChange={(d, tm) => save({ due_date: d, due_time: d ? tm : null })} />
            </PopField>
          </Row>
          <Row label="Priority">
            {canEdit ? (
              <div className="pt-0.5">
                <PriorityChips value={t.priority} onChange={(p) => save({ priority: p })} />
              </div>
            ) : (
              <span className="inline-block pt-1.5">
                <PriorityFlag priority={t.priority} withLabel />
              </span>
            )}
          </Row>
          <Row label="Progress">
            <div className="flex items-center gap-3 pt-1.5">
              {canUpdate && !hasChecklist && isOpen(t) ? (
                <ProgressSlider value={t.progress} onChange={(v) => save({ progress: v })} />
              ) : (
                <ProgressBar value={t.progress} className="max-w-56 flex-1" />
              )}
              <span className="w-10 text-xs tabular-nums">{t.progress}%</span>
            </div>
          </Row>
          <Row label="Reminder">
            <PopField text={t.remind_at ? reminderText(t.remind_at) : null} empty="None" disabled={!canUpdate}>
              <ReminderPicker value={t.remind_at} due={{ date: t.due_date, time: t.due_time }} onChange={(v) => save({ remind_at: v })} />
            </PopField>
          </Row>
          <Row label="Repeat">
            {canEdit ? (
              <div className="w-56">
                <RepeatSelect value={t.repeat} onChange={(v) => save({ repeat: v })} />
              </div>
            ) : (
              <span className="inline-block pt-1.5">{repeatLabel(t.repeat)}</span>
            )}
          </Row>
          <Row label="Bucket">
            {canEdit ? (
              <div className="w-56">
                <BucketSelect value={t.bucket} onChange={(v) => save({ bucket: v })} />
              </div>
            ) : (
              <span className="inline-block pt-1.5">{t.bucket_name ?? "—"}</span>
            )}
          </Row>
          <Row label="Labels">
            {canEdit ? (
              <div className="pt-0.5">
                <LabelsPicker value={t.labels.map((l) => l.id)} onChange={(ids) => save({ labels: ids })} />
              </div>
            ) : t.labels.length ? (
              <span className="flex flex-wrap gap-1 pt-1.5">
                {t.labels.map((l) => (
                  <LabelChip key={l.id} label={l} />
                ))}
              </span>
            ) : (
              <span className="text-muted-foreground inline-block pt-1.5">—</span>
            )}
          </Row>
          <Row label="Watchers">
            {canEdit ? (
              <PeoplePicker value={t.watchers.map((w) => w.id)} onChange={(ids) => save({ watchers: ids }, false)} />
            ) : (
              <span className="inline-block pt-1.5">{t.watchers.map((w) => w.name).join(", ") || "—"}</span>
            )}
          </Row>
          <Row label="Starts">
            {canEdit ? (
              <Input type="date" value={t.start_date ?? ""} onChange={(e) => save({ start_date: e.target.value || null })} className="w-44" />
            ) : (
              <span className="inline-block pt-1.5">{t.start_date ? formatDate(t.start_date) : "—"}</span>
            )}
          </Row>
        </dl>

        <DescriptionField task={t} onSave={(description) => save({ description })} />
        <TaskChecklist taskId={t.id} canUpdate={canUpdate} />
        <TaskActivity task={t} />
      </SheetBody>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{t.title}"?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90 text-white" onClick={() => remove.mutate(t.id, { onSuccess: onClose })}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function TitleField({ task, onSave }: { task: ApiTask; onSave: (title: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  useEffect(() => setTitle(task.title), [task.title]);
  const done = !isOpen(task);

  if (!task.can_edit || !editing) {
    return (
      <SheetTitle
        className={cn("text-xl", task.can_edit && "hover:bg-accent/50 -mx-2 cursor-text rounded-md px-2", done && "text-muted-foreground line-through")}
        onClick={() => task.can_edit && setEditing(true)}
      >
        {task.title}
      </SheetTitle>
    );
  }
  function commit() {
    setEditing(false);
    const v = title.trim();
    if (v && v !== task.title) onSave(v);
    else setTitle(task.title);
  }
  return (
    <>
      <SheetTitle className="sr-only">{task.title}</SheetTitle>
      <Input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setTitle(task.title);
            setEditing(false);
          }
        }}
        className="h-10 text-lg font-semibold"
        aria-label="Task"
      />
    </>
  );
}

function DescriptionField({ task, onSave }: { task: ApiTask; onSave: (d: string) => void }) {
  const [text, setText] = useState(task.description);
  useEffect(() => setText(task.description), [task.description]);
  if (!task.can_edit) {
    return task.description ? (
      <section className="space-y-1">
        <h3 className="font-headline text-sm font-semibold">Details</h3>
        <p className="text-sm whitespace-pre-line">{task.description}</p>
      </section>
    ) : null;
  }
  return (
    <section className="space-y-1">
      <h3 className="font-headline text-sm font-semibold">Details</h3>
      <Textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text.trim() !== task.description.trim() && onSave(text.trim())}
        placeholder="Add details"
        aria-label="Details"
      />
    </section>
  );
}

/** Progress in steps of 10, saved when let go. */
function ProgressSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      type="range"
      min={0}
      max={100}
      step={10}
      value={v}
      aria-label="Progress"
      onChange={(e) => setV(Number(e.target.value))}
      onPointerUp={() => v !== value && onChange(v)}
      onKeyUp={() => v !== value && onChange(v)}
      className="accent-brand h-1.5 max-w-56 flex-1 cursor-pointer"
    />
  );
}

