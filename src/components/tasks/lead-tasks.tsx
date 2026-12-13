import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useTasks } from "@/hooks/use-tasks";
import { isOpen } from "@/lib/tasks";
import { cn } from "@/lib/utils";
import { Avatars, DueChip, PriorityFlag, StatusPill } from "@/pages/tasks/parts";
import { TaskDialog } from "@/pages/tasks/task-dialog";
import { TaskSheet } from "@/pages/tasks/task-sheet";

/** Bucket list tasks about this lead (or organization): open ones first, with Add. */
export function LeadTasks({ leadId, leadName, card = false }: { leadId: number; leadName: string; card?: boolean }) {
  const q = useTasks({ view: "all", lead: leadId, page_size: 30 });
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const rows = q.data?.results ?? [];
  const openCount = rows.filter(isOpen).length;

  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-sm font-semibold">
          Tasks{openCount ? <span className="text-muted-foreground font-normal"> · {openCount} open</span> : null}
        </h3>
        <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
          <Plus /> Add
        </Button>
      </div>
      {q.isLoading ? (
        <Skeleton className="h-12 w-full" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">No tasks.</p>
      ) : (
        <ul className="divide-border divide-y rounded-lg border">
          {rows.map((t) => (
            <li key={t.id}>
              <button type="button" onClick={() => setOpen(t.id)} className="hover:bg-accent/40 flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left">
                <PriorityFlag priority={t.priority} />
                <span className={cn("min-w-0 flex-1 truncate text-sm", !isOpen(t) && "text-muted-foreground line-through")}>{t.title}</span>
                {isOpen(t) ? <DueChip task={t} /> : <StatusPill status={t.status} />}
                <Avatars people={t.assignees} max={2} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <TaskDialog open={adding} onClose={() => setAdding(false)} preset={{ lead: { id: leadId, name: leadName } }} onCreated={(t) => setOpen(t.id)} />
      <TaskSheet taskId={open} onClose={() => setOpen(null)} />
    </>
  );
  return card ? <Card className="gap-3 p-5">{body}</Card> : <section className="space-y-3">{body}</section>;
}
