import { Download, FileText, Paperclip, PencilLine, Trash2, Upload } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useTaskAttachments, useTaskComments, useTaskHistory, useTaskPart, useTaskPeople } from "@/hooks/use-tasks";
import { formatDateTime } from "@/lib/leads-format";
import { ago } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { tasksService } from "@/services/tasks.service";
import type { ApiTask, ApiTaskComment, ApiTaskEvent, TaskPerson } from "@/types/tasks";
import { Avatar } from "./parts";

/** Comments, files and the task's history, as tabs. */
export function TaskActivity({ task }: { task: ApiTask }) {
  const [tab, setTab] = useState("comments");
  return (
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="comments">Comments{task.comments_count ? ` · ${task.comments_count}` : ""}</TabsTrigger>
        <TabsTrigger value="files">Files{task.attachments_count ? ` · ${task.attachments_count}` : ""}</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent value="comments" className="pt-3">
        <Comments task={task} />
      </TabsContent>
      <TabsContent value="files" className="pt-3">
        <Files task={task} />
      </TabsContent>
      <TabsContent value="history" className="pt-3">
        <History taskId={task.id} enabled={tab === "history"} />
      </TabsContent>
    </Tabs>
  );
}

/* --------------------------------------------------------------- comments */

/** The people whose "@Name" is still in the text. */
function mentionedIn(body: string, people: TaskPerson[]) {
  return people.filter((p) => body.includes(`@${p.name}`)).map((p) => p.id);
}

function CommentBody({ body, people }: { body: string; people: TaskPerson[] }) {
  // @Name in bold, links clickable, line breaks kept.
  const names = people.map((p) => p.name).sort((a, b) => b.length - a.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(${[...names.map((n) => `@${escape(n)}`), "https?://\\S+"].join("|")})`, "g");
  const parts = names.length ? body.split(pattern) : body.split(/(https?:\/\/\S+)/g);
  return (
    <p className="text-sm whitespace-pre-line">
      {parts.map((part, i) =>
        part.startsWith("@") && names.includes(part.slice(1)) ? (
          <span key={i} className="text-brand font-medium">
            {part}
          </span>
        ) : /^https?:\/\//.test(part) ? (
          <a key={i} href={part} target="_blank" rel="noreferrer" className="text-brand break-all underline">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  );
}

/** A box that offers people when "@" is typed. */
function MentionBox({
  value,
  onChange,
  onSubmit,
  people,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  people: TaskPerson[];
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const matches = useMemo(
    () => (query == null ? [] : people.filter((p) => p.name.toLowerCase().includes(query.toLowerCase())).slice(0, 6)),
    [people, query],
  );

  function look(text: string, caret: number) {
    const m = /(?:^|\s)@([\w ]{0,20})$/.exec(text.slice(0, caret));
    setQuery(m && !m[1].includes("  ") ? m[1] : null);
    setActive(0);
  }
  function pick(p: TaskPerson) {
    const el = ref.current;
    const caret = el?.selectionStart ?? value.length;
    const before = value.slice(0, caret).replace(/@([\w ]{0,20})$/, `@${p.name} `);
    const next = before + value.slice(caret);
    onChange(next);
    setQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(before.length, before.length);
    });
  }

  return (
    <div className="relative">
      <Textarea
        ref={ref}
        rows={2}
        value={value}
        autoFocus={autoFocus}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          look(e.target.value, e.target.selectionStart);
        }}
        onKeyDown={(e) => {
          if (matches.length) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a + (e.key === "ArrowDown" ? 1 : matches.length - 1)) % matches.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              pick(matches[active]);
              return;
            }
            if (e.key === "Escape") {
              setQuery(null);
              return;
            }
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            onSubmit();
          }
        }}
        onBlur={() => window.setTimeout(() => setQuery(null), 150)}
      />
      {matches.length > 0 && (
        <ul className="bg-popover absolute bottom-full left-0 z-20 mb-1 w-64 overflow-hidden rounded-md border p-1 shadow-md" role="listbox">
          {matches.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(p);
                }}
                className={cn("flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left text-sm", i === active && "bg-accent")}
              >
                <Avatar person={p} />
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Comments({ task }: { task: ApiTask }) {
  const { user } = useAuth();
  const q = useTaskComments(task.id);
  const peopleQ = useTaskPeople();
  const people = peopleQ.data ?? [];
  const [body, setBody] = useState("");
  const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
  const add = useTaskPart(task.id, (b: string) => tasksService.addComment(task.id, b, mentionedIn(b, people)), "Could not post the comment");
  const update = useTaskPart(
    task.id,
    ({ id, body: b }: { id: number; body: string }) => tasksService.updateComment(task.id, id, b, mentionedIn(b, people)),
    "Could not save the comment",
  );
  const remove = useTaskPart(task.id, (id: number) => tasksService.removeComment(task.id, id), "Could not delete the comment");
  const rows = q.data ?? [];

  function send() {
    const b = body.trim();
    if (!b) return;
    add.mutate(b, { onSuccess: () => setBody("") });
  }

  return (
    <div className="space-y-4">
      {q.isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">No comments yet.</p>
      ) : (
        <ul className="space-y-4">
          {rows.map((c: ApiTaskComment) => {
            const mine = c.author === user?.id;
            return (
              <li key={c.id} className="group flex gap-3">
                <Avatar person={{ id: c.author ?? 0, name: c.author_name ?? "?" }} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs">
                    <span className="font-semibold">{c.author_name ?? "Someone"}</span>
                    <span className="text-muted-foreground" title={formatDateTime(c.created_at)}>
                      {" "}
                      · {ago(c.created_at)}
                      {c.edited_at && " · edited"}
                    </span>
                  </p>
                  {editing?.id === c.id ? (
                    <div className="mt-1 space-y-2">
                      <MentionBox
                        value={editing.body}
                        onChange={(v) => setEditing({ id: c.id, body: v })}
                        onSubmit={() => update.mutate({ id: c.id, body: editing.body.trim() }, { onSuccess: () => setEditing(null) })}
                        people={people}
                        autoFocus
                      />
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="brand"
                          loading={update.isPending}
                          onClick={() => update.mutate({ id: c.id, body: editing.body.trim() }, { onSuccess: () => setEditing(null) })}
                        >
                          Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <CommentBody body={c.body} people={people} />
                  )}
                </div>
                {(mine || task.can_edit) && editing?.id !== c.id && (
                  <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                    {mine && (
                      <button
                        type="button"
                        aria-label="Edit comment"
                        className="text-muted-foreground hover:text-foreground cursor-pointer rounded p-1"
                        onClick={() => setEditing({ id: c.id, body: c.body })}
                      >
                        <PencilLine className="size-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Delete comment"
                      className="text-muted-foreground hover:text-destructive cursor-pointer rounded p-1"
                      onClick={() => remove.mutate(c.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="space-y-2">
        <MentionBox value={body} onChange={setBody} onSubmit={send} people={people} placeholder="Write a comment" />
        <div className="flex justify-end">
          <Button size="sm" variant="brand" onClick={send} loading={add.isPending} disabled={!body.trim() || add.isPending}>
            Comment
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ files */

const sizeText = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const MAX_BYTES = 15 * 1_048_576;

function Files({ task }: { task: ApiTask }) {
  const { user } = useAuth();
  const q = useTaskAttachments(task.id);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [error, setError] = useState("");
  const upload = useTaskPart(task.id, (f: File) => tasksService.addAttachment(task.id, f), "Could not upload the file", "File added");
  const remove = useTaskPart(task.id, (id: number) => tasksService.removeAttachment(task.id, id), "Could not remove the file");
  const rows = q.data ?? [];

  function send(files: FileList | null) {
    setError("");
    for (const f of Array.from(files ?? [])) {
      if (f.size > MAX_BYTES) {
        setError(`${f.name} is larger than 15 MB.`);
        continue;
      }
      upload.mutate(f);
    }
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          send(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center gap-2 rounded-lg border border-dashed p-4 text-center text-sm",
          over ? "border-brand bg-brand-fixed-dim/10" : "text-muted-foreground",
        )}
      >
        <Upload className="size-5" />
        <span>Drop files here</span>
        <Button size="sm" variant="outline" onClick={() => input.current?.click()} loading={upload.isPending}>
          <Paperclip /> Choose file
        </Button>
        <input ref={input} type="file" multiple className="hidden" onChange={(e) => send(e.target.files)} />
      </div>
      {error && <p className="text-destructive text-xs">{error}</p>}
      {rows.length > 0 && (
        <ul className="divide-border divide-y rounded-lg border">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileText className="text-muted-foreground size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <a href={a.url} target="_blank" rel="noreferrer" className="block truncate font-medium hover:underline">
                  {a.name}
                </a>
                <p className="text-muted-foreground text-xs">
                  {[sizeText(a.size), a.uploaded_by_name, ago(a.created_at)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <a href={`${a.url}?download=1`} className="text-muted-foreground hover:text-foreground rounded p-1" aria-label={`Download ${a.name}`}>
                <Download className="size-4" />
              </a>
              {(task.can_edit || a.uploaded_by === user?.id) && (
                <button
                  type="button"
                  aria-label={`Remove ${a.name}`}
                  className="text-muted-foreground hover:text-destructive cursor-pointer rounded p-1"
                  onClick={() => remove.mutate(a.id)}
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- history */

/** One history line, in words. */
function eventText(e: ApiTaskEvent): string {
  const { kind, field, before, after, note } = e;
  switch (kind) {
    case "created":
      return "created the task";
    case "completed":
      return "finished the task";
    case "reopened":
      return "reopened the task";
    case "assigned":
      return `assigned ${after}`;
    case "unassigned":
      return `took ${before} off the task`;
    case "watcher_added":
      return `added ${after} as a watcher`;
    case "watcher_removed":
      return `removed ${before} as a watcher`;
    case "label_added":
      return `added the label ${after}`;
    case "label_removed":
      return `removed the label ${before}`;
    case "checklist_added":
      return `added the step "${after}"`;
    case "checklist_done":
      return `ticked "${after}"`;
    case "checklist_undone":
      return `unticked "${after}"`;
    case "checklist_removed":
      return `removed the step "${before}"`;
    case "checklist_edited":
      return `renamed the step "${before}" to "${after}"`;
    case "comment":
      return "commented";
    case "comment_edited":
      return "edited a comment";
    case "comment_deleted":
      return "deleted a comment";
    case "attachment_added":
      return `attached ${after}`;
    case "attachment_removed":
      return `removed the file ${before}`;
    case "repeated":
      return note || "made the next one";
    case "description":
      return "changed the details";
    default:
      if (before && after) return `changed ${field.toLowerCase()} from ${before} to ${after}`;
      if (after) return `set ${field.toLowerCase()} to ${after}`;
      if (before) return `cleared ${field.toLowerCase()} (was ${before})`;
      return note || `changed ${field.toLowerCase() || "the task"}`;
  }
}

function History({ taskId, enabled }: { taskId: number; enabled: boolean }) {
  const q = useTaskHistory(taskId, enabled);
  const rows = q.data ?? [];
  if (q.isLoading) return <Skeleton className="h-24 w-full" />;
  if (rows.length === 0) return <p className="text-muted-foreground text-sm">Nothing yet.</p>;
  return (
    <ol className="border-border ml-2 space-y-3 border-l pl-4">
      {rows.map((e) => (
        <li key={e.id} className="relative text-sm">
          <span className="bg-border absolute top-1.5 -left-[21px] size-2.5 rounded-full" />
          <span className="font-medium">{e.actor_name ?? "The system"}</span> {eventText(e)}
          <span className="text-muted-foreground text-xs" title={formatDateTime(e.created_at)}>
            {" "}
            · {ago(e.created_at)}
          </span>
        </li>
      ))}
    </ol>
  );
}
