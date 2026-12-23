import { useEffect, useMemo, useState } from "react";
import { Segmented } from "@/components/segmented";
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
import { Textarea } from "@/components/ui/textarea";
import { useCourseBatches } from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useChangeCourse, useChangeCoursePreview, useLeadEnrollments, useSeatAction } from "@/hooks/use-leads";
import { apiErrorMessage } from "@/lib/api";
import { addMonths, partsAreValid, splitEvenly } from "@/lib/due-dates";
import { JOIN_LABEL, listedFeeFor } from "@/lib/join-type";
import { formatNPR } from "@/lib/leads-format";
import { batchOption, canSit, courseChangeBlock, localToday, takesNoOne } from "@/lib/seats";
import { needsShift } from "@/lib/shifts";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { JoinType } from "@/types";
import type { ApiChangeCourseParams, ApiDuePart, ApiEnrollment, ApiSeatAction } from "@/types/leads-api";
import { DuePartsEditor } from "./due-dates";

type Mode = "batch" | "course";

/** Statuses that hold a course: no second enrollment in one of those. */
const HOLDS_COURSE = new Set(["pending", "confirmed", "active", "completed", "paused"]);

/** The seat action Batch mode runs: Move when seated, Resume when paused, else Join. */
function seatActionFor(e: ApiEnrollment): ApiSeatAction {
  if (e.seat_state === "seated") return "move";
  if (e.seat_state === "paused") return "resume";
  return "join";
}

function Field({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</span>
    </div>
  );
}

/**
 * Change batch (same course: Move, the money stays on the first batch) or
 * change course (what was paid counts toward the new course, with a live preview).
 */
export function ChangeDialog({
  leadId,
  enrollment,
  open,
  onClose,
  initialMode = "batch",
}: {
  leadId?: number;
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
  initialMode?: Mode;
}) {
  const block = courseChangeBlock(enrollment);
  const batchBlock = canSit(enrollment) ? null : "Only a confirmed, active or completed enrollment sits in a batch.";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode(initialMode === "course" && !block ? "course" : batchBlock && !block ? "course" : "batch");
    setReason("");
    // Reset on open only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Change batch or course</DialogTitle>
          <DialogDescription>
            {enrollment.course_name}
            {enrollment.current_batch_name ? ` · ${enrollment.current_batch_name}` : ""}
          </DialogDescription>
        </DialogHeader>
        <Segmented<Mode>
          label="Change"
          className="w-full"
          options={[
            { value: "batch", label: "Batch", disabled: !!batchBlock, title: batchBlock ?? "Same course, another batch" },
            { value: "course", label: "Course", disabled: !!block, title: block ?? "Another course" },
          ]}
          value={mode}
          onChange={setMode}
        />
        {mode === "batch" ? (
          <BatchPart
            leadId={leadId}
            enrollment={enrollment}
            open={open}
            reason={reason}
            setReason={setReason}
            onClose={onClose}
          />
        ) : (
          <CoursePart
            leadId={leadId}
            enrollment={enrollment}
            open={open}
            reason={reason}
            setReason={setReason}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReasonField({ reason, setReason }: { reason: string; setReason: (v: string) => void }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor="change-reason" required>
        Reason
      </Label>
      <Textarea
        id="change-reason"
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Enter reason"
      />
    </div>
  );
}

interface PartProps {
  leadId?: number;
  enrollment: ApiEnrollment;
  open: boolean;
  reason: string;
  setReason: (v: string) => void;
  onClose: () => void;
}

/* ------------------------------------------------------------------ batch */

function BatchPart({ leadId, enrollment, open, reason, setReason, onClose }: PartProps) {
  const action = seatActionFor(enrollment);
  const [batch, setBatch] = useState("");
  const [shift, setShift] = useState("");
  const [day, setDay] = useState(localToday());
  const seat = useSeatAction(leadId);
  const batchesQ = useCourseBatches(
    { course: enrollment.course, status: ["upcoming", "running"], is_active: true, page_size: 100 },
    open,
  );
  const options = (batchesQ.data?.results ?? []).filter((b) => b.id !== enrollment.current_batch);
  const picked = options.find((b) => String(b.id) === batch);
  const shiftMissing = needsShift(picked) && !shift;
  const feeOn = enrollment.is_repeat
    ? enrollment.repeat_of_batch_name
    : enrollment.batch_name;

  useEffect(() => {
    if (!open) return;
    setBatch("");
    setShift("");
    setDay(localToday());
  }, [open]);

  return (
    <>
      <div className="grid gap-4">
        <div className="grid min-w-0 gap-2">
          <Label required>New batch</Label>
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
          {feeOn && (
            <p className="text-muted-foreground text-xs">
              Only the seat moves. The fee and payments stay on {feeOn}.
            </p>
          )}
        </div>
        <ShiftChips batch={picked} value={shift} onChange={setShift} />
        <div className="grid gap-2">
          <Label htmlFor="change-day" required>
            From
          </Label>
          <Input id="change-day" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </div>
        <ReasonField reason={reason} setReason={setReason} />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="brand"
          loading={seat.isPending}
          disabled={!batch || !day || shiftMissing || !reason.trim() || seat.isPending}
          onClick={() =>
            seat.mutate(
              {
                id: enrollment.id,
                action,
                body: {
                  reason: reason.trim(),
                  started_on: day,
                  batch: Number(batch),
                  ...(shift ? { shift: Number(shift) } : {}),
                },
              },
              { onSuccess: onClose },
            )
          }
        >
          Change batch
        </Button>
      </DialogFooter>
    </>
  );
}

/* ----------------------------------------------------------------- course */

function CoursePart({ leadId, enrollment, open, reason, setReason, onClose }: PartProps) {
  const isOtj = enrollment.join_type === "otj";
  const [course, setCourse] = useState("");
  const [batch, setBatch] = useState("");
  const [shift, setShift] = useState("");
  const [joinType, setJoinType] = useState<JoinType>(enrollment.join_type === "jrp" ? "jrp" : "normal");
  const [discount, setDiscount] = useState("");
  const [splitDue, setSplitDue] = useState(false);
  const [dueOn, setDueOn] = useState(addMonths(localToday(), 0));
  const [parts, setParts] = useState<ApiDuePart[]>([]);
  const change = useChangeCourse(leadId);

  const coursesQ = useCourses(1, 100, "");
  const { enrollments } = useLeadEnrollments(open ? leadId : undefined, { page_size: 100 });
  const taken = useMemo(
    () => new Set(enrollments.filter((e) => HOLDS_COURSE.has(e.status)).map((e) => e.course)),
    [enrollments],
  );
  const courses = (coursesQ.data?.results ?? []).filter(
    (c) => c.id !== enrollment.course && !taken.has(c.id),
  );
  const courseObj = courses.find((c) => String(c.id) === course);
  const batchesQ = useCourseBatches(
    { course: Number(course), status: ["upcoming", "running"], is_active: true, page_size: 100 },
    open && !!course,
  );
  const batches = batchesQ.data?.results ?? [];
  const picked = batches.find((b) => String(b.id) === batch);
  const shiftMissing = !!batch && needsShift(picked) && !shift;

  const effectiveJoin: JoinType = isOtj ? "otj" : joinType;
  const listed = courseObj ? listedFeeFor(courseObj, effectiveJoin) : null;
  const jrpMissing = !!courseObj && effectiveJoin === "jrp" && listed == null;
  const discountN = Number(discount) || 0;
  const discountBad = discountN < 0 || (listed != null && discountN > listed);

  useEffect(() => {
    if (!open) return;
    setCourse("");
    setBatch("");
    setShift("");
    setJoinType(enrollment.join_type === "jrp" ? "jrp" : "normal");
    setDiscount("");
    setSplitDue(false);
    setDueOn(localToday());
    setParts([]);
  }, [open, enrollment.join_type]);

  const params = useMemo<ApiChangeCourseParams | null>(
    () =>
      course && !jrpMissing && !discountBad
        ? {
            course: Number(course),
            ...(isOtj ? {} : { join_type: joinType }),
            standard_discount: String(discountN),
            additional_discount: "0",
          }
        : null,
    [course, jrpMissing, discountBad, isOtj, joinType, discountN],
  );
  const debounced = useDebouncedValue(params, 300);
  const previewQ = useChangeCoursePreview(leadId, enrollment.id, debounced);
  const preview = debounced && params ? previewQ.data : undefined;
  const stale = params !== debounced || previewQ.isFetching;
  const leftToPay = preview ? Number(preview.left_to_pay) : 0;
  const paid = preview ? Number(preview.paid) : Number(enrollment.total_paid ?? 0);
  const extraOnOld = preview ? Number(preview.extra_on_old) : 0;
  const newName = courseObj?.name ?? "the new course";
  const oldName = enrollment.course_name ?? "the old course";

  // Split due dates follow the amount left to pay.
  useEffect(() => {
    if (splitDue && leftToPay > 0) setParts((p) => (p.length ? p : splitEvenly(leftToPay, 2, dueOn)));
  }, [splitDue, leftToPay, dueOn]);

  const dueReady = leftToPay <= 0 || (splitDue ? partsAreValid(parts, leftToPay) : !!dueOn);
  const canSubmit =
    !!course &&
    !!preview &&
    !stale &&
    !previewQ.isError &&
    !shiftMissing &&
    dueReady &&
    !!reason.trim() &&
    !change.isPending;

  function submit() {
    if (!canSubmit || !params) return;
    const due_dates =
      leftToPay > 0 ? (splitDue ? parts : [{ due_on: dueOn, amount: String(leftToPay) }]) : undefined;
    change.mutate(
      {
        id: enrollment.id,
        body: {
          ...params,
          batch: batch ? Number(batch) : null,
          ...(shift ? { shift: Number(shift) } : {}),
          ...(due_dates ? { due_dates } : {}),
          reason: reason.trim(),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <>
      <div className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-2">
            <Label required>New course</Label>
            <Select
              value={course || undefined}
              onValueChange={(v) => {
                setCourse(v);
                setBatch("");
                setShift("");
                setParts([]);
              }}
              disabled={coursesQ.isLoading}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue placeholder={coursesQ.isLoading ? "Loading courses…" : "Select course"} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label>Batch</Label>
            <Select
              value={batch || "none"}
              onValueChange={(v) => {
                setBatch(v === "none" ? "" : v);
                setShift("");
              }}
              disabled={!course || batchesQ.isLoading}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue placeholder="Pick later" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Pick later</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b)}>
                    {batchOption(b)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {batch && <ShiftChips batch={picked} value={shift} onChange={setShift} />}

        {isOtj ? (
          <p className="text-muted-foreground text-xs">
            Stays OTJ: the partner keeps paying, so there is no fee here.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>Joins as</Label>
            <Segmented<JoinType>
              label="Joins as"
              options={[
                { value: "normal", label: JOIN_LABEL.normal },
                { value: "jrp", label: JOIN_LABEL.jrp },
              ]}
              value={joinType}
              onChange={setJoinType}
            />
          </div>
        )}

        {!isOtj && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label>Listed fee</Label>
              <Input readOnly value={listed != null ? formatNPR(listed) : courseObj ? "No JRP price" : "—"} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="change-discount">Discount</Label>
              <Input
                id="change-discount"
                type="number"
                inputMode="decimal"
                min={0}
                placeholder="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                disabled={!courseObj || listed == null}
              />
            </div>
          </div>
        )}
        {jrpMissing && (
          <p className="text-destructive text-xs">
            {courseObj?.name} has no JRP price. Set it on the course first, or pick Normal.
          </p>
        )}
        {discountBad && <p className="text-destructive text-xs">The discount can't be more than the listed fee.</p>}

        {course && previewQ.isError && params && (
          <p className="text-destructive text-sm">{apiErrorMessage(previewQ.error, "Could not work out the change")}</p>
        )}
        {preview && !previewQ.isError && (
          <div className={`bg-muted/40 grid gap-2 rounded-lg border p-3 ${stale ? "opacity-60" : ""}`}>
            {paid > 0 ? (
              <p className="text-sm">
                {formatNPR(paid)} paid stays on <span className="font-medium">{oldName}</span>. That course closes at
                what was paid. {formatNPR(Number(preview.credit))} counts toward{" "}
                <span className="font-medium">{newName}</span>.
              </p>
            ) : (
              <p className="text-sm">
                Nothing paid yet on <span className="font-medium">{oldName}</span>. Its unpaid fee is dropped.
              </p>
            )}
            {!isOtj && (
              <div className="grid gap-1 border-t pt-2">
                <Field label="New fee" value={formatNPR(Number(preview.net))} />
                <Field label="Already paid" value={`− ${formatNPR(Number(preview.credit))}`} />
                <Field label="Left to pay" value={formatNPR(leftToPay)} strong />
              </div>
            )}
            {extraOnOld > 0 && (
              <p className="text-xs text-amber-700 dark:text-amber-400">
                {formatNPR(extraOnOld)} more than the new fee. It stays on {oldName}. Refund it from Payments if
                needed.
              </p>
            )}
          </div>
        )}

        {preview && leftToPay > 0 && (
          <div className="grid gap-2">
            {splitDue ? (
              <DuePartsEditor total={leftToPay} parts={parts} onChange={setParts} />
            ) : (
              <>
                <Label htmlFor="change-due" required>
                  Due date
                </Label>
                <Input id="change-due" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
              </>
            )}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto justify-self-start p-0"
              onClick={() => {
                setSplitDue((s) => !s);
                setParts([]);
              }}
            >
              {splitDue ? "One due date" : "Split into parts"}
            </Button>
          </div>
        )}

        <ReasonField reason={reason} setReason={setReason} />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={change.isPending} disabled={!canSubmit} onClick={submit}>
          Change course
        </Button>
      </DialogFooter>
    </>
  );
}
