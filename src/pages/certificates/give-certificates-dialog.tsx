import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useBatchStudents, useCourseBatches } from "@/hooks/use-batches";
import { useCertificates, useGiveCertificates } from "@/hooks/use-certificates";
import { useRole } from "@/context/role";
import { IssueButtons, IssueDateField, issueReady, useIssueDate } from "./issue-options";

/** Pick a batch, tick its students, and give each a certificate: saved only, or saved and emailed. */
export function GiveCertificatesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [batchId, setBatchId] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const issue = useIssueDate();
  const { reset } = issue;
  const canEarly = useRole().can("certificates.issue_early");
  const id = batchId ? Number(batchId) : null;

  useEffect(() => {
    if (open) {
      setBatchId("");
      setPicked(new Set());
      reset();
    }
  }, [open, reset]);
  useEffect(() => setPicked(new Set()), [batchId]);

  const batches = useCourseBatches({ page_size: 200 }, open);
  const students = useBatchStudents(open ? id : null);
  const existing = useCertificates({ course_batch: id ?? undefined, status: "valid" }, open && id != null);
  const give = useGiveCertificates();

  const options = (batches.data?.results ?? []).map((b) => ({
    value: String(b.id),
    label: b.course_name && !b.name.includes(b.course_name) ? `${b.name} · ${b.course_name}` : b.name,
  }));
  const batchStart = (batches.data?.results ?? []).find((b) => b.id === id)?.start_date ?? null;
  const has = useMemo(() => new Set((existing.data?.results ?? []).map((c) => c.enrollment)), [existing.data]);
  const seated = students.data?.seated ?? [];
  const free = seated.filter((s) => !has.has(s.enrollment));
  const allPicked = free.length > 0 && free.every((s) => picked.has(s.enrollment));

  const toggle = (enrollment: number, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p);
      if (on) next.add(enrollment);
      else next.delete(enrollment);
      return next;
    });

  const loading = id != null && (students.isLoading || existing.isLoading);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Give certificate</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-2">
            <Label>Batch</Label>
            <Combobox
              value={batchId}
              onChange={setBatchId}
              options={options}
              placeholder="Select batch"
              searchPlaceholder="Search batch"
              emptyText="No batches"
              loading={batches.isLoading}
            />
          </div>

          <IssueDateField issue={issue} batchStart={batchStart} />

          {id != null && (
            <div className="grid gap-2">
              <div className="flex items-center justify-between">
                <Label>Students</Label>
                {free.length > 0 && (
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={allPicked}
                      onCheckedChange={(on) =>
                        setPicked(on === true ? new Set(free.map((s) => s.enrollment)) : new Set())
                      }
                    />
                    All
                  </label>
                )}
              </div>
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : seated.length === 0 ? (
                <p className="text-muted-foreground py-3 text-sm">No students in this batch.</p>
              ) : (
                <ul className="max-h-72 divide-y overflow-y-auto rounded-md border">
                  {seated.map((s) => {
                    const given = has.has(s.enrollment);
                    return (
                      <li key={s.enrollment}>
                        <label
                          className={
                            given
                              ? "flex items-center gap-3 px-3 py-2 opacity-70"
                              : "hover:bg-muted/50 flex cursor-pointer items-center gap-3 px-3 py-2"
                          }
                        >
                          <Checkbox
                            disabled={given}
                            checked={given || picked.has(s.enrollment)}
                            onCheckedChange={(on) => toggle(s.enrollment, on === true)}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{s.name}</span>
                            <span className="text-muted-foreground block truncate text-xs">
                              {[s.student_id, s.shift_name].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          {given && <Badge variant="outline">Has certificate</Badge>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <IssueButtons
          disabled={id == null || picked.size === 0 || !issueReady(issue, canEarly, batchStart)}
          pending={give.isPending}
          sending={!!give.variables?.send}
          onCancel={() => onOpenChange(false)}
          onIssue={(send) =>
            id != null &&
            give.mutate(
              {
                courseBatch: id,
                enrollments: [...picked],
                completedOn: issue.day,
                earlyReason: issue.earlyReason || undefined,
                send,
              },
              { onSuccess: () => onOpenChange(false) },
            )
          }
        />
      </DialogContent>
    </Dialog>
  );
}
