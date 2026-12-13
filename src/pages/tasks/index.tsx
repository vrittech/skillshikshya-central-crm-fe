import { Building2, CheckCircle2, Circle, Columns3, List, MessageSquare, Paperclip, Plus, Search, Settings2, SquareCheckBig } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useCreateTask, useTaskBadge, useTaskBuckets, useTaskCounts, useTaskLabels, useTaskPeople, useTasks, useUpdateTask } from "@/hooks/use-tasks";
import { dueGroup, isOpen, parseQuickAdd } from "@/lib/tasks";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { TASK_DUES, TASK_PRIORITIES, TASK_STATUSES, TASK_VIEWS, type ApiTask, type TaskDue, type TaskPriority, type TaskStatus, type TaskView } from "@/types/tasks";
import { ManageDialog } from "./manage-dialog";
import { Avatars, ColorDot, DueChip, LabelChip, PriorityFlag, ProgressBar, StatusPill } from "./parts";
import { TaskDialog } from "./task-dialog";
import { TaskSheet } from "./task-sheet";

type Layout = "list" | "board";
const LAYOUT_KEY = "crm:tasks-layout";
const isView = (v: string | null): v is TaskView => TASK_VIEWS.some((x) => x.value === v);

/** Bucket list: the team's tasks, the same in every workspace. */
export default function TasksPage() {
  const [params, setParams] = useSearchParams();
  const view: TaskView = isView(params.get("view")) ? (params.get("view") as TaskView) : "mine";
  const openId = Number(params.get("task")) || null;
  const [layout, setLayout] = useState<Layout>(() => (localStorage.getItem(LAYOUT_KEY) === "board" ? "board" : "list"));
  const [bucket, setBucket] = useState<number | null>(null);
  const [due, setDue] = useState<TaskDue | null>(null);
  const [priorities, setPriorities] = useState<TaskPriority[]>([]);
  const [label, setLabel] = useState("");
  const [person, setPerson] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [adding, setAdding] = useState<{ title?: string } | null>(null);
  const [managing, setManaging] = useState(false);

  useEffect(() => setPage(1), [view, bucket, due, priorities, label, person, showDone, search, pageSize]);
  useEffect(() => localStorage.setItem(LAYOUT_KEY, layout), [layout]);

  const setView = (v: TaskView) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (v === "mine") p.delete("view");
        else p.set("view", v);
        return p;
      },
      { replace: true },
    );
  const openTask = (id: number | null) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (id == null) p.delete("task");
      else p.set("task", String(id));
      return p;
    });

  const filters = useMemo(
    () => ({
      view,
      bucket: bucket ?? undefined,
      priority__in: priorities.length ? priorities.join(",") : undefined,
      label: label || undefined,
      assignee: person || undefined,
      search: search || undefined,
    }),
    [view, bucket, priorities, label, person, search],
  );
  // The list shows open tasks unless Done is on; the board shows every column.
  const open = layout === "list" && !showDone ? true : undefined;
  const countsQ = useTaskCounts({ ...filters, open });
  const listQ = useTasks({
    ...filters,
    open,
    due: due ?? undefined,
    status__in: layout === "board" && !showDone ? "todo,in_progress,waiting,done" : undefined,
    page,
    page_size: layout === "board" ? 100 : pageSize,
  });
  const badgeQ = useTaskBadge();
  const rows = listQ.data?.results ?? [];
  const counts = countsQ.data;
  const badge = badgeQ.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Bucket list</h1>
          {badge && (badge.overdue > 0 || badge.today > 0 || badge.new > 0) && (
            <p className="text-muted-foreground mt-1 text-sm">
              {[
                badge.overdue > 0 && <span key="o" className="font-medium text-red-600">{badge.overdue} overdue</span>,
                badge.today > 0 && <span key="t" className="font-medium text-amber-700">{badge.today} due today</span>,
                badge.new > 0 && <span key="n">{badge.new} new</span>,
              ]
                .filter(Boolean)
                .flatMap((el, i) => (i ? [<span key={`s${i}`}> · </span>, el] : [el]))}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="bg-muted flex rounded-md p-0.5" role="radiogroup" aria-label="Layout">
            {(
              [
                ["list", List, "List"],
                ["board", Columns3, "Board"],
              ] as const
            ).map(([value, Icon, text]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={layout === value}
                onClick={() => setLayout(value)}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium",
                  layout === value ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" /> {text}
              </button>
            ))}
          </div>
          <Button variant="outline" size="icon" aria-label="Buckets, labels and notifications" onClick={() => setManaging(true)}>
            <Settings2 />
          </Button>
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding({})}>
            <Plus /> New task
          </Button>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b" role="tablist">
        {TASK_VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            role="tab"
            aria-selected={view === v.value}
            onClick={() => setView(v.value)}
            className={cn(
              "-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
              view === v.value ? "border-brand text-foreground" : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            {v.label}
            {v.value === "mine" && badge?.open ? <span className="text-muted-foreground ml-1.5 text-xs">{badge.open}</span> : null}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[13rem_1fr]">
        <BucketRail value={bucket} onChange={setBucket} onManage={() => setManaging(true)} />

        <div className="min-w-0 space-y-3">
          <QuickAdd bucket={bucket} onMore={(title) => setAdding({ title })} />

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-52 flex-1">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="Search tasks" className="pl-9" />
            </div>
            <PersonFilter value={person} onChange={setPerson} />
            <LabelFilter value={label} onChange={setLabel} />
            <Chip active={showDone} onClick={() => setShowDone((v) => !v)}>
              <SquareCheckBig /> Show done
            </Chip>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {layout === "list" && (
              <>
                <Chip active={due == null} onClick={() => setDue(null)}>
                  All{counts ? ` · ${counts.total}` : ""}
                </Chip>
                {TASK_DUES.filter((d) => !counts || counts.by_due[d.value] > 0 || due === d.value).map((d) => (
                  <Chip
                    key={d.value}
                    active={due === d.value}
                    onClick={() => setDue(due === d.value ? null : d.value)}
                    className={cn(d.value === "overdue" && counts?.by_due.overdue ? "text-red-600" : undefined)}
                  >
                    {d.label}
                    {counts && ` · ${counts.by_due[d.value]}`}
                  </Chip>
                ))}
                <span className="bg-border mx-1 h-5 w-px" />
              </>
            )}
            {TASK_PRIORITIES.map((p) => (
              <Chip
                key={p.value}
                active={priorities.includes(p.value)}
                onClick={() => setPriorities((v) => (v.includes(p.value) ? v.filter((x) => x !== p.value) : [...v, p.value]))}
              >
                <PriorityFlag priority={p.value} />
                {p.label}
                {counts && counts.by_priority[p.value] ? ` · ${counts.by_priority[p.value]}` : ""}
              </Chip>
            ))}
          </div>

          {listQ.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : layout === "board" ? (
            <Board rows={rows} showDone={showDone} onOpen={openTask} />
          ) : rows.length === 0 ? (
            <div className="bg-card rounded-lg border">
              <EmptyState
                title={search || due || priorities.length || label || person || bucket ? "No tasks match" : view === "mine" ? "Nothing on your list" : "No tasks here"}
                description=""
              />
            </div>
          ) : (
            <>
              <Grouped rows={rows} view={view} onOpen={openTask} />
              <ListPager page={page} pageSize={pageSize} count={listQ.data?.count ?? 0} noun="tasks" onPage={setPage} onPageSize={setPageSize} />
            </>
          )}
        </div>
      </div>

      <TaskDialog open={adding != null} onClose={() => setAdding(null)} preset={{ title: adding?.title, bucket }} onCreated={(t) => openTask(t.id)} />
      <TaskSheet taskId={openId} onClose={() => openTask(null)} />
      <ManageDialog open={managing} onClose={() => setManaging(false)} />
    </div>
  );
}

/* ------------------------------------------------------------- quick add */

function QuickAdd({ bucket, onMore }: { bucket: number | null; onMore: (title: string) => void }) {
  const peopleQ = useTaskPeople();
  const labelsQ = useTaskLabels();
  const bucketsQ = useTaskBuckets();
  const create = useCreateTask();
  const [text, setText] = useState("");
  const parsed = useMemo(
    () => parseQuickAdd(text, { people: peopleQ.data ?? [], labels: labelsQ.data ?? [], buckets: bucketsQ.data ?? [] }),
    [text, peopleQ.data, labelsQ.data, bucketsQ.data],
  );

  function submit() {
    if (!parsed.title.trim()) return;
    create.mutate(
      {
        title: parsed.title.trim(),
        priority: parsed.priority ?? "normal",
        due_date: parsed.due_date ?? null,
        due_time: parsed.due_time ?? null,
        assignees: parsed.assignees.map((p) => p.id),
        labels: parsed.labels.map((l) => l.id),
        bucket: parsed.bucket?.id ?? bucket,
      },
      { onSuccess: () => setText("") },
    );
  }

  return (
    <div className="bg-card rounded-lg border p-2">
      <div className="flex items-center gap-2">
        <Plus className="text-muted-foreground ml-1 size-4 shrink-0" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Add a task: Call Phoenix tomorrow 3pm !high @name #label"
          aria-label="Add a task"
          className="placeholder:text-muted-foreground h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
          disabled={create.isPending}
        />
        {text.trim() && (
          <>
            <Button size="sm" variant="ghost" onClick={() => onMore(parsed.title || text)}>
              More
            </Button>
            <Button size="sm" variant="brand" onClick={submit} loading={create.isPending} disabled={!parsed.title.trim()}>
              Add
            </Button>
          </>
        )}
      </div>
      {parsed.found.length > 0 && (
        <div className="flex flex-wrap gap-1 px-7 pt-1 pb-1">
          {parsed.found.map((f, i) => (
            <span key={`${f}${i}`} className="bg-brand-fixed-dim/15 text-brand-container rounded px-1.5 py-0.5 text-[11px] font-medium">
              {f}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- filters */

function PersonFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const q = useTaskPeople();
  return (
    <div className="w-48">
      <Combobox
        value={value}
        onChange={onChange}
        options={(q.data ?? []).map((p) => ({ value: String(p.id), label: p.name }))}
        placeholder="Anyone"
        searchPlaceholder="Search people…"
        emptyText="No one found."
      />
    </div>
  );
}

function LabelFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const q = useTaskLabels();
  if (!q.data?.length) return null;
  return (
    <div className="w-40">
      <Combobox
        value={value}
        onChange={onChange}
        options={q.data.map((l) => ({ value: String(l.id), label: l.name }))}
        placeholder="Any label"
        searchPlaceholder="Search labels…"
        emptyText="No label found."
      />
    </div>
  );
}

function BucketRail({ value, onChange, onManage }: { value: number | null; onChange: (v: number | null) => void; onManage: () => void }) {
  const q = useTaskBuckets();
  const buckets = q.data ?? [];
  const item = (active: boolean) =>
    cn(
      "flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm",
      active ? "bg-brand-fixed-dim/15 text-brand-container font-medium" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
    );
  return (
    <nav aria-label="Buckets" className="space-y-1">
      <p className="text-muted-foreground px-2.5 pb-1 text-[11px] font-semibold tracking-wide uppercase">Buckets</p>
      <button type="button" className={item(value == null)} onClick={() => onChange(null)}>
        <span className="flex-1">All tasks</span>
      </button>
      {buckets.map((b) => (
        <button key={b.id} type="button" className={item(value === b.id)} onClick={() => onChange(value === b.id ? null : b.id)}>
          <ColorDot color={b.color} />
          <span className="min-w-0 flex-1 truncate">{b.name}</span>
          {b.open_count > 0 && <span className="text-xs tabular-nums">{b.open_count}</span>}
        </button>
      ))}
      <button type="button" className={item(false)} onClick={onManage}>
        <Plus className="size-3.5" /> <span className="flex-1">New bucket</span>
      </button>
    </nav>
  );
}

/* -------------------------------------------------------------------- list */

const GROUP_LABEL: Record<TaskDue | "done", string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  week: "This week",
  later: "Later",
  none: "No date",
  done: "Done",
};
const GROUP_ORDER: (TaskDue | "done")[] = ["overdue", "today", "tomorrow", "week", "later", "none", "done"];

function Grouped({ rows, view, onOpen }: { rows: ApiTask[]; view: TaskView; onOpen: (id: number) => void }) {
  const groups = new Map<TaskDue | "done", ApiTask[]>();
  for (const t of rows) {
    const g = isOpen(t) ? dueGroup(t) : "done";
    groups.set(g, [...(groups.get(g) ?? []), t]);
  }
  return (
    <div className="space-y-4">
      {GROUP_ORDER.filter((g) => groups.has(g)).map((g) => (
        <section key={g} className="bg-card overflow-hidden rounded-lg border">
          <h2 className={cn("flex items-center gap-2 border-b px-4 py-2 text-xs font-semibold", g === "overdue" ? "text-red-600" : "text-muted-foreground")}>
            {GROUP_LABEL[g]}
            <span className="font-normal">{groups.get(g)?.length}</span>
          </h2>
          <ul className="divide-border divide-y">
            {groups.get(g)?.map((t) => (
              <TaskRow key={t.id} task={t} view={view} onOpen={() => onOpen(t.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function DoneToggle({ task }: { task: ApiTask }) {
  const update = useUpdateTask();
  const open = isOpen(task);
  const busy = update.isPending;
  return (
    <button
      type="button"
      aria-label={open ? `Mark "${task.title}" done` : `Reopen "${task.title}"`}
      disabled={!task.can_update || busy}
      onClick={(e) => {
        e.stopPropagation();
        update.mutate({ id: task.id, body: { status: open ? "done" : "todo" } });
      }}
      className={cn(
        "shrink-0 rounded-full transition-colors enabled:cursor-pointer disabled:opacity-40",
        open ? "text-muted-foreground hover:text-emerald-600" : "text-emerald-600",
      )}
    >
      {open ? <Circle className="size-5" /> : <CheckCircle2 className="size-5" />}
    </button>
  );
}

function Meta({ task }: { task: ApiTask }) {
  const bits: React.ReactNode[] = [];
  if (task.bucket_name)
    bits.push(
      <span key="b" className="flex items-center gap-1">
        <ColorDot color={task.bucket_color} />
        {task.bucket_name}
      </span>,
    );
  if (task.lead_name)
    bits.push(
      <span key="l" className="flex items-center gap-1">
        <Building2 className="size-3" />
        {task.lead_name}
      </span>,
    );
  if (task.checklist_total)
    bits.push(
      <span key="c" className="flex items-center gap-1 tabular-nums">
        <SquareCheckBig className="size-3" />
        {task.checklist_done}/{task.checklist_total}
      </span>,
    );
  if (task.comments_count)
    bits.push(
      <span key="m" className="flex items-center gap-1 tabular-nums">
        <MessageSquare className="size-3" />
        {task.comments_count}
      </span>,
    );
  if (task.attachments_count)
    bits.push(
      <span key="a" className="flex items-center gap-1 tabular-nums">
        <Paperclip className="size-3" />
        {task.attachments_count}
      </span>,
    );
  if (!bits.length && !task.labels.length) return null;
  return (
    <div className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {task.labels.map((l) => (
        <LabelChip key={l.id} label={l} />
      ))}
      {bits}
    </div>
  );
}

function TaskRow({ task, view, onOpen }: { task: ApiTask; view: TaskView; onOpen: () => void }) {
  const { user } = useAuth();
  const others = task.assignees.filter((a) => a.id !== user?.id);
  const people = view === "created" ? task.assignees : others;
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
        className="hover:bg-accent/40 flex cursor-pointer items-center gap-3 px-4 py-2.5"
      >
        <DoneToggle task={task} />
        <div className="min-w-0 flex-1">
          <p className={cn("flex items-center gap-2 text-sm font-medium", !isOpen(task) && "text-muted-foreground line-through")}>
            <PriorityFlag priority={task.priority} />
            <span className="truncate">{task.title}</span>
            {task.is_new && <span className="bg-brand size-2 shrink-0 rounded-full" aria-label="New" title="New" />}
          </p>
          <Meta task={task} />
        </div>
        {task.status !== "todo" && isOpen(task) && <StatusPill status={task.status} className="hidden sm:inline-flex" />}
        {task.progress > 0 && isOpen(task) && (
          <span className="hidden w-16 items-center gap-1.5 sm:flex" title={`${task.progress}%`}>
            <ProgressBar value={task.progress} className="flex-1" />
          </span>
        )}
        {view === "created" && isOpen(task) && task.assignees.some((a) => !a.seen) && (
          <span className="text-muted-foreground hidden text-[11px] whitespace-nowrap md:inline">Not opened yet</span>
        )}
        <span className="flex w-28 justify-end">
          <DueChip task={task} />
        </span>
        <span className="flex w-20 justify-end">
          <Avatars people={people} />
        </span>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------------- board */

const BOARD: TaskStatus[] = ["todo", "in_progress", "waiting", "done"];

function Board({ rows, showDone, onOpen }: { rows: ApiTask[]; showDone: boolean; onOpen: (id: number) => void }) {
  const update = useUpdateTask();
  const [over, setOver] = useState<TaskStatus | null>(null);
  const columns = showDone ? [...BOARD, "cancelled" as TaskStatus] : BOARD;
  const byStatus = (s: TaskStatus) => rows.filter((t) => t.status === s);

  function drop(status: TaskStatus, e: React.DragEvent) {
    e.preventDefault();
    setOver(null);
    const id = Number(e.dataTransfer.getData("text/task"));
    const task = rows.find((t) => t.id === id);
    if (!task || task.status === status || !task.can_update) return;
    update.mutate({ id, body: { status }, quiet: status !== "done" });
  }

  return (
    <div className="grid auto-cols-[minmax(12rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
      {columns.map((s) => {
        const meta = TASK_STATUSES.find((x) => x.value === s);
        const items = byStatus(s);
        return (
          <section
            key={s}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(s);
            }}
            onDragLeave={() => setOver((o) => (o === s ? null : o))}
            onDrop={(e) => drop(s, e)}
            className={cn("bg-surface-container-low flex min-h-64 flex-col rounded-lg border p-2", over === s && "ring-brand ring-2")}
          >
            <h2 className="flex items-center gap-2 px-1.5 pt-1 pb-2 text-xs font-semibold">
              <span className={cn("size-2 rounded-full", meta?.dot)} />
              {meta?.label}
              <span className="text-muted-foreground font-normal">{items.length}</span>
            </h2>
            <ul className="space-y-2">
              {items.map((t) => (
                <li
                  key={t.id}
                  draggable={t.can_update}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/task", String(t.id));
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => onOpen(t.id)}
                  className="bg-card hover:border-foreground/20 cursor-pointer space-y-2 rounded-md border p-2.5 shadow-xs"
                >
                  <p className={cn("flex items-start gap-1.5 text-sm font-medium", !isOpen(t) && "text-muted-foreground line-through")}>
                    <PriorityFlag priority={t.priority} />
                    <span className="min-w-0 flex-1">{t.title}</span>
                    {t.is_new && <span className="bg-brand mt-1.5 size-2 shrink-0 rounded-full" aria-label="New" />}
                  </p>
                  <Meta task={t} />
                  {t.progress > 0 && isOpen(t) && <ProgressBar value={t.progress} />}
                  <div className="flex items-center justify-between gap-2">
                    <DueChip task={t} />
                    <Avatars people={t.assignees} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
