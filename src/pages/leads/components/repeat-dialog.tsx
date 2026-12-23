import { useEffect, useState } from "react";
import { ShiftChips } from "@/components/shift-chips";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCourseBatches } from "@/hooks/use-batches";
import { useAddRepeat } from "@/hooks/use-leads";
import { formatNPR } from "@/lib/leads-format";
import { batchOption, localToday, takesNoOne } from "@/lib/seats";
import { needsShift } from "@/lib/shifts";
import type { ApiEnrollment } from "@/types/leads-api";

/** The batches this person already sits in or holds a seat for in the course. */
function takenBatches(e: ApiEnrollment) {
  const ids = new Set<number>();
  if (e.batch != null) ids.add(e.batch);
  if (e.current_batch != null) ids.add(e.current_batch);
  for (const r of e.repeats ?? []) if (r.batch != null) ids.add(r.batch);
  return ids;
}

/**
 * Sit the same course again in another batch. No new fee and no invoice: the
 * money, paid or due, stays on the first enrollment.
 */
export function RepeatDialog({
  leadId,
  enrollment,
  open,
  onClose,
  presetBatch,
}: {
  leadId?: number;
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
  /** The batch to pick first, e.g. the one whose page this was opened from. */
  presetBatch?: number;
}) {
  const [batch, setBatch] = useState("");
  const [shift, setShift] = useState("");
  const [day, setDay] = useState(localToday());
  const [reason, setReason] = useState("");
  const repeat = useAddRepeat(leadId);
  const batchesQ = useCourseBatches(
    { course: enrollment.course, status: ["upcoming", "running"], is_active: true, page_size: 100 },
    open,
  );
  const taken = takenBatches(enrollment);
  const options = (batchesQ.data?.results ?? []).filter((b) => !taken.has(b.id));
  const picked = options.find((b) => String(b.id) === batch);
  const shiftMissing = needsShift(picked) && !shift;
  // The fee sits on the first enrollment; a repeat seat points at it.
  const feeOn = enrollment.is_repeat ? enrollment.repeat_of_batch_name : enrollment.batch_name;
  const due = Number(enrollment.remaining_amount);

  useEffect(() => {
    if (!open) return;
    setBatch(presetBatch != null && !taken.has(presetBatch) ? String(presetBatch) : "");
    setShift("");
    setDay(localToday());
    setReason("");
    // taken is derived from enrollment; reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, presetBatch]);

  function submit() {
    if (!batch || shiftMissing) return;
    repeat.mutate(
      {
        id: enrollment.id,
        body: {
          batch: Number(batch),
          ...(shift ? { shift: Number(shift) } : {}),
          started_on: day,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Repeat {enrollment.course_name ?? "the course"}</DialogTitle>
          <DialogDescription>
            A seat in another batch with no new fee. Payments stay on {feeOn ?? "the first batch"}
            {!enrollment.is_repeat && due > 0 ? `, where ${formatNPR(due)} is still due` : ""}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-1">
          <div className="grid min-w-0 gap-2">
            <Label required>Batch</Label>
            <Select
              value={batch || undefined}
              onValueChange={(v) => {
                setBatch(v);
                setShift("");
              }}
              disabled={batchesQ.isLoading}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue placeholder={batchesQ.isLoading ? "Loading batches…" : "Select batch"} />
              </SelectTrigger>
              <SelectContent>
                {options.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b)}>
                    {batchOption(b)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!batchesQ.isLoading && options.length === 0 && (
              <p className="text-muted-foreground text-xs">No other open batch of this course.</p>
            )}
          </div>
          <ShiftChips batch={picked} value={shift} onChange={setShift} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="repeat-day" required>
                Starts
              </Label>
              <Input id="repeat-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="repeat-reason">Reason</Label>
              <Input
                id="repeat-reason"
                placeholder="Optional"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            loading={repeat.isPending}
            disabled={!batch || !day || shiftMissing || repeat.isPending}
            onClick={submit}
          >
            Add repeat seat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
