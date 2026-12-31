import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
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
import { Skeleton } from "@/components/ui/skeleton";
import { RepeatBadge } from "@/components/join-badge";
import { Segmented } from "@/components/segmented";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { ShiftChips } from "@/components/shift-chips";
import { needsShift } from "@/lib/shifts";
import { useCourseBatch, useCourseBatches } from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useLeadOptions } from "@/hooks/use-lead-options";
import {
  useAddEnrollment,
  useAddRepeat,
  useApiLead,
  useConfirmEnrollment,
  useCourseCheck,
  useEnroll,
  useLeadEnrollments,
  useUpdateEnrollment,
} from "@/hooks/use-leads";
import { JOIN_TYPES, listedFeeFor } from "@/lib/join-type";
import { CourseFormDialog } from "@/pages/courses/course-form-dialog";
import type { JoinType } from "@/types";
import { addMonths, partsAreValid, splitEvenly } from "@/lib/due-dates";
import { formatNPR } from "@/lib/leads-format";
import { batchOption, localToday, takesNoOne } from "@/lib/seats";
import type { ApiDuePart, ApiEnrollment } from "@/types/leads-api";
import { DuePartsEditor } from "./due-dates";
import { lastAccount } from "@/lib/last-account";
import { AccountChips, PillButton } from "./payment-fields";

const round = (n: number) => Math.round(n * 100) / 100;

function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return <p className="text-destructive text-xs">{children}</p>;
}

interface EnrollDialogProps {
  open: boolean;
  onClose: () => void;
  /** Runs after a save, e.g. to close the dialog this one was opened from. */
  onDone?: () => void;
  leadId?: number;
  leadName?: string;
  primaryCourseId?: number | null;
  /** The lead is a student already, so this adds another course. */
  converted?: boolean;
  /** A pending enrollment to confirm. */
  enrollment?: ApiEnrollment | null;
  /** Confirm the lead's pending enrollment when it has one. */
  usePending?: boolean;
  /** Pick the lead in the dialog. */
  allowLeadPick?: boolean;
  /** With no lead: the student's (one is made for a student added by hand). */
  studentId?: number;
  /** Course and batch picked already, e.g. from the batch page. */
  courseId?: number;
  batchId?: number;
  title?: string;
}

/**
 * Convert to student in one step: joins as (Normal, JRP, OTJ), course, batch,
 * fee less one discount, and the first payment. Confirm makes the lead a
 * student. Someone who can't take payments saves it as pending, and someone
 * who can confirms it here later. OTJ takes no payment (the partner pays), and
 * someone already in the course gets a repeat seat instead of a new fee.
 */
export function EnrollDialog(props: EnrollDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="sm:max-w-lg">{props.open && <EnrollBody {...props} />}</DialogContent>
    </Dialog>
  );
}

function EnrollBody(props: EnrollDialogProps) {
  const lookUp = props.usePending && !props.enrollment ? props.leadId : undefined;
  const { enrollments, isLoading } = useLeadEnrollments(lookUp, { status: "pending" });
  // The lead's join type (Normal, JRP, OTJ) and OTJ batch preselect the form.
  const leadQ = useApiLead(props.leadId);
  // Chosen once: a refresh after a save must not swap the form under the user.
  const chosen = useRef<ApiEnrollment | null | undefined>(undefined);
  if ((lookUp != null && isLoading) || (props.leadId != null && leadQ.isLoading)) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{props.title ?? (props.converted ? "Enroll in a course" : "Convert to student")}</DialogTitle>
        </DialogHeader>
        <Skeleton className="h-64 w-full" />
      </>
    );
  }
  if (chosen.current === undefined) {
    chosen.current =
      props.enrollment ??
      (lookUp != null ? (enrollments.find((e) => e.status === "pending" && e.lead === lookUp) ?? null) : null);
  }
  const pending = chosen.current;
  return <EnrollForm key={pending?.id ?? "new"} {...props} pending={pending} />;
}

/** Statuses a repeat seat can be added on. */
const REPEATABLE = new Set(["confirmed", "active", "completed"]);

function EnrollForm({
  pending,
  leadId: presetLead,
  leadName,
  primaryCourseId,
  converted,
  allowLeadPick,
  studentId,
  courseId,
  batchId,
  title,
  onClose,
  onDone,
}: EnrollDialogProps & { pending: ApiEnrollment | null }) {
  const { can } = useRole();
  const { hasPerm } = useAuth();
  const canCreate = can("enrollment.create");
  const canManage = can("enrollment.manage");
  const canPay = can("payment.record");

  // The lead
  const pickLead = !!allowLeadPick && presetLead == null && !pending;
  const [pickedLead, setPickedLead] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const leadOptionsQ = useLeadOptions(pickLead ? leadSearch : "");
  const leadId = presetLead ?? pending?.lead ?? (pickedLead ? Number(pickedLead) : undefined);
  const leadQ = useApiLead(leadId);
  const apiLead = leadQ.data?.id === leadId ? leadQ.data : undefined;

  // Course and batch (fixed on a pending enrollment)
  const coursesQ = useCourses(1, 100, "");
  const courses = useMemo(() => coursesQ.data?.results ?? [], [coursesQ.data]);
  const [course, setCourse] = useState<number | undefined>(
    pending?.course ?? courseId ?? primaryCourseId ?? undefined,
  );
  const courseObj = courses.find((c) => c.id === course);
  const [batch, setBatch] = useState<number | undefined>(pending?.batch ?? batchId ?? undefined);
  const batchesQ = useCourseBatches(
    { course, page_size: 100, is_active: true, status: ["upcoming", "running"] },
    !pending && course != null,
  );
  const batches = useMemo(() => batchesQ.data?.results ?? [], [batchesQ.data]);
  const chosenBatch = batches.find((b) => b.id === batch);
  // A JRP lead's batch picked at Add student: pre-selected when it is a batch
  // of the chosen course with a seat left. A full one is left for them to pick.
  const preferredBatch = apiLead?.join_type === "jrp" ? (apiLead.preferred_batch ?? null) : null;
  const preferredDone = useRef(false);
  useEffect(() => {
    if (preferredDone.current || pending || batchId != null || batch != null || preferredBatch == null) return;
    if (course == null || batchesQ.isLoading || batchesQ.isPlaceholderData) return;
    const b = batches.find((x) => x.id === preferredBatch);
    if (!b) return;
    preferredDone.current = true;
    if (!takesNoOne(b)) setBatch(b.id);
  }, [pending, batchId, batch, preferredBatch, course, batches, batchesQ.isLoading, batchesQ.isPlaceholderData]);
  // The shift of the batch: picked here, or on the pending enrollment.
  const [shift, setShift] = useState(pending?.shift != null ? String(pending.shift) : "");
  const pendingBatchQ = useCourseBatch(pending?.batch ?? null);
  const shiftBatch = pending ? pendingBatchQ.data : chosenBatch;
  const shiftMissing = needsShift(shiftBatch) && !shift;

  // Already takes this course: a repeat seat instead of a new paid enrollment.
  const checkQ = useCourseCheck(!pending && leadId != null ? leadId : undefined, course);
  const check = checkQ.data;
  const repeatOf =
    check && check.course === course && check.suggest === "repeat"
      ? (check.enrollments.find((e) => REPEATABLE.has(e.status)) ?? check.enrollments[0])
      : undefined;
  const isRepeat = !!repeatOf;
  const checking = !pending && leadId != null && course != null && checkQ.isLoading;
  const hasSeatHere = (id: number) => !!repeatOf && (repeatOf.batch === id || repeatOf.current_batch === id);

  // Joins as: picked here, else the pending enrollment's, else the lead's own.
  const [joinPick, setJoinPick] = useState<JoinType | null>(pending?.join_type ?? null);
  const joinType: JoinType = joinPick ?? apiLead?.join_type ?? "normal";
  const isOtj = joinType === "otj";
  const otjPlace = pending?.otj ?? apiLead?.otj?.[0] ?? null;
  const otjMissing = isOtj && !otjPlace;
  const listedForType = listedFeeFor(courseObj, joinType);
  const jrpMissing = joinType === "jrp" && course != null && courseObj != null && listedForType == null;
  const [coursePriceOpen, setCoursePriceOpen] = useState(false);

  // The price: listed fee less one discount
  const sameAsPending = !!pending && joinType === (pending.join_type ?? "normal");
  const listed = sameAsPending ? Number(pending.listed_fee) : (listedForType ?? 0);
  const priceOpen = !pending || Number(pending.total_paid ?? 0) === 0;
  const savedDiscount = pending ? round(Number(pending.listed_fee) - Number(pending.agreed_amount)) : 0;
  const [discount, setDiscount] = useState(savedDiscount ? String(savedDiscount) : "");
  const discountN = isOtj ? 0 : Number(discount || 0);
  const discountError = !priceOpen
    ? null
    : discountN < 0
      ? "Can't be below 0"
      : discountN > listed
        ? `More than the listed fee (${formatNPR(listed)})`
        : null;
  const total = priceOpen ? Math.max(round(listed - discountN), 0) : Number(pending?.agreed_amount ?? 0);

  // What is paid so far (a pending enrollment may have a payment already)
  const netPaid = pending ? Number(pending.total_paid ?? 0) - Number(pending.refunds_total ?? 0) : 0;
  const settled = pending ? Number(pending.discounts_total ?? 0) + Number(pending.write_offs_total ?? 0) : 0;
  // OTJ: the partner pays, so nothing is paid here and Confirm needs no payment.
  const needsPayment = !isOtj && total - Number(pending?.discounts_total ?? 0) > 0 && netPaid <= 0;
  const canConfirm = pending ? canManage : canCreate && canManage;
  const takesPayment = needsPayment && canPay && canConfirm;
  // Someone who can't take money saves the enrollment as pending.
  const saveOnly = !isRepeat && !pending && canCreate && (!canConfirm || (needsPayment && !takesPayment));

  // The first payment
  const [amount, setAmount] = useState("");
  const [account, setAccount] = useState<number | null>(lastAccount);
  const [reference, setReference] = useState("");
  const leftToPay = Math.max(round(total - Math.max(netPaid, 0) - settled), 0);
  const amountN = Number(amount || 0);
  const amountError =
    takesPayment && amount
      ? amountN <= 0
        ? "Enter an amount above 0"
        : amountN > leftToPay
          ? `More than left to pay (${formatNPR(leftToPay)})`
          : null
      : null;
  const firstAmount = takesPayment && !amountError ? amountN : 0;
  const balance = Math.max(round(leftToPay - firstAmount), 0);

  // When the rest is due: one date, or split into parts
  const [dueOn, setDueOn] = useState(() => addMonths(localToday(), 1));
  const [split, setSplit] = useState(false);
  const [parts, setParts] = useState<ApiDuePart[]>([]);
  // A new balance is split again over the same number of parts.
  useEffect(() => {
    setParts((prev) => (prev.length ? splitEvenly(balance, prev.length, prev[0].due_on) : prev));
  }, [balance]);
  const showDue = !isOtj && !saveOnly && total > 0 && balance > 0;
  const dueParts: ApiDuePart[] = showDue ? (split ? parts : [{ due_on: dueOn, amount: String(balance) }]) : [];
  const dueOk = !showDue || (split ? partsAreValid(parts, balance) : !!dueOn);

  const blocked = isRepeat
    ? !canManage
    : pending
      ? !canManage || (needsPayment && !takesPayment)
      : !canCreate;
  const person = leadId != null || studentId != null;
  const repeatValid = batch != null && !hasSeatHere(batch) && !(chosenBatch && takesNoOne(chosenBatch));
  const valid = isRepeat
    ? person && course != null && !blocked && !shiftMissing && repeatValid
    : person &&
      course != null &&
      !checking &&
      !discountError &&
      !jrpMissing &&
      !otjMissing &&
      !blocked &&
      !shiftMissing &&
      (saveOnly || ((!takesPayment || (amountN > 0 && !amountError && account != null)) && dueOk));

  const enroll = useEnroll(leadId, studentId);
  const addEnrollment = useAddEnrollment(leadId, studentId);
  const update = useUpdateEnrollment(leadId);
  const confirm = useConfirmEnrollment();
  const addRepeat = useAddRepeat(leadId);
  const saving =
    enroll.isPending || addEnrollment.isPending || update.isPending || confirm.isPending || addRepeat.isPending;

  function done() {
    onClose();
    onDone?.();
  }

  async function submit() {
    if (!valid) return;
    if (isRepeat && repeatOf && batch != null) {
      addRepeat.mutate(
        {
          id: repeatOf.id,
          body: { batch, ...(shift ? { shift: Number(shift) } : {}), started_on: localToday() },
        },
        { onSuccess: done },
      );
      return;
    }
    // OTJ: the fee is 0 and the server sets it; Normal and JRP send the price worked out here.
    const price = isOtj
      ? {}
      : { standard_discount: String(discountN), additional_discount: "0", agreed_amount: String(total) };
    const firstPayment =
      takesPayment && account != null
        ? { amount: String(amountN), account, transaction_reference: reference.trim() || undefined }
        : undefined;
    const dueDates = dueParts.length ? dueParts : undefined;
    if (!pending) {
      const payload = {
        course,
        batch: batch ?? null,
        ...(shift ? { shift: Number(shift) } : {}),
        enrollment_date: localToday(),
        join_type: joinType,
        ...price,
      };
      if (saveOnly) addEnrollment.mutate(payload, { onSuccess: done });
      else enroll.mutate({ payload, firstPayment, dueDates }, { onSuccess: done });
      return;
    }
    const shiftChanged = shift !== "" && Number(shift) !== (pending.shift ?? null);
    const joinChanged = joinType !== (pending.join_type ?? "normal");
    const priceChanged = priceOpen && (discountN !== savedDiscount || joinChanged);
    if (priceChanged || shiftChanged) {
      try {
        await update.mutateAsync({
          id: pending.id,
          payload: {
            ...(priceChanged ? { ...price, ...(joinChanged ? { join_type: joinType } : {}) } : {}),
            ...(shiftChanged ? { shift: Number(shift) } : {}),
          },
        });
      } catch {
        return; // the hook shows the error
      }
    }
    if (leadId == null) return;
    confirm.mutate({ leadId, id: pending.id, dueDates, firstPayment }, { onSuccess: done });
  }

  const about = [
    leadName ?? pending?.lead_name,
    pending ? [pending.course_name, pending.batch_name].filter(Boolean).join(" · ") : null,
  ].filter(Boolean);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title ?? (converted ? "Enroll in a course" : "Convert to student")}</DialogTitle>
        {about.length > 0 && <DialogDescription>{about.join(" · ")}</DialogDescription>}
      </DialogHeader>

      <div className="grid gap-4 py-1">
        {pickLead && (
          <div className="grid gap-2">
            <Label required>Lead</Label>
            <Combobox
              value={pickedLead}
              onChange={setPickedLead}
              onSearchChange={setLeadSearch}
              options={leadOptionsQ.options}
              loading={leadOptionsQ.isLoading && !!leadSearch}
              placeholder="Search leads by name or phone…"
              searchPlaceholder="Type to search…"
              emptyText="No leads match."
            />
          </div>
        )}

        {!isRepeat && (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label>Joins as</Label>
              <Segmented
                label="Joins as"
                options={JOIN_TYPES.map((j) => ({ value: j.value, label: j.label, title: j.hint }))}
                value={joinType}
                onChange={setJoinPick}
                disabled={!!pending && !priceOpen}
              />
            </div>
            {isOtj &&
              (otjPlace ? (
                <p className="text-muted-foreground text-xs">
                  <span className="text-foreground font-medium">{otjPlace.partner_name}</span> ·{" "}
                  {otjPlace.otj_batch_name}. The partner pays, so no payment is taken here. The batch can be picked
                  later.
                </p>
              ) : (
                <FieldError>Add them to a partner&apos;s OTJ batch first (OTJ page).</FieldError>
              ))}
          </div>
        )}

        {!pending && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-2">
              <Label htmlFor="enroll-course" required>
                Course
              </Label>
              <Select
                value={course != null ? String(course) : undefined}
                onValueChange={(v) => {
                  setCourse(Number(v));
                  setBatch(undefined);
                }}
              >
                <SelectTrigger id="enroll-course" className="min-w-0 [&>span]:truncate">
                  <SelectValue placeholder="Select course" />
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
              <Label htmlFor="enroll-batch" required={isRepeat}>
                Batch
              </Label>
              <Select
                value={batch != null ? String(batch) : undefined}
                onValueChange={(v) => {
                  setBatch(Number(v));
                  setShift("");
                }}
                disabled={course == null || batchesQ.isLoading}
              >
                <SelectTrigger id="enroll-batch" className="min-w-0 [&>span]:truncate">
                  <SelectValue placeholder={course == null ? "Select a course first" : "Select batch"} />
                </SelectTrigger>
                <SelectContent>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b) || (isRepeat && hasSeatHere(b.id))}>
                      {batchOption(b)}
                      {isRepeat && hasSeatHere(b.id) ? " · their batch" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {chosenBatch && takesNoOne(chosenBatch) && (
                <FieldError>{chosenBatch.capacity == null ? "This batch has no seats set." : "This batch is full."}</FieldError>
              )}
              {isRepeat && batch != null && hasSeatHere(batch) && (
                <FieldError>They are in this batch already. Pick another batch.</FieldError>
              )}
              {preferredBatch != null && batch === preferredBatch && batchId == null && (
                <p className="text-muted-foreground text-xs">The batch picked when they were added.</p>
              )}
              {preferredBatch != null && batch == null && (() => {
                const b = batches.find((x) => x.id === preferredBatch);
                return b && takesNoOne(b) ? (
                  <p className="text-muted-foreground text-xs">{b.name}, picked when they were added, is full. Pick another batch.</p>
                ) : null;
              })()}
              {isOtj && !isRepeat && batch == null && course != null && (
                <p className="text-muted-foreground text-xs">Optional: an OTJ student can be placed later.</p>
              )}
            </div>
          </div>
        )}
        <ShiftChips batch={shiftBatch} value={shift} onChange={setShift} />

        {isRepeat && repeatOf ? (
          <div className="rounded-lg border border-sky-200 bg-sky-50/60 px-3 py-2.5 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <RepeatBadge /> Already a student of {courseObj?.name ?? "this course"}
            </p>
            <p className="text-muted-foreground mt-1">
              Added as a repeat seat: no new fee. Payments stay on{" "}
              <span className="text-foreground font-medium">{repeatOf.batch_name ?? "their first batch"}</span>
              {Number(repeatOf.money.due) > 0
                ? `, where ${formatNPR(Number(repeatOf.money.due))} is still due.`
                : ", which is paid in full."}
            </p>
            {!canManage && <FieldError>You can&apos;t add repeat seats.</FieldError>}
          </div>
        ) : (
          <>
            {!isOtj && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="enroll-fee">
                    Listed fee{joinType === "jrp" ? " (JRP price)" : ""}
                  </Label>
                  <Input id="enroll-fee" value={jrpMissing ? "—" : formatNPR(listed)} readOnly disabled />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="enroll-discount">Discount</Label>
                  <Input
                    id="enroll-discount"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    placeholder="0"
                    value={discount}
                    disabled={!priceOpen || jrpMissing}
                    onChange={(e) => setDiscount(e.target.value)}
                  />
                  <FieldError>{discountError}</FieldError>
                </div>
              </div>
            )}
            {jrpMissing && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
                <span>This course has no JRP price.</span>
                {hasPerm("course.change_course") && courseObj && (
                  <Button size="sm" variant="outline" onClick={() => setCoursePriceOpen(true)}>
                    Set JRP price
                  </Button>
                )}
              </div>
            )}

            <div className="bg-muted/60 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2.5">
              <span className="text-muted-foreground text-sm">{isOtj ? "Student pays" : "Total to receive"}</span>
              <span className="font-headline text-xl font-semibold tabular-nums">
                {isOtj ? "Paid by partner" : formatNPR(total)}
              </span>
            </div>
          </>
        )}

        {!isRepeat && pending && netPaid > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Paid</span>
            <span className="font-semibold tabular-nums">{formatNPR(netPaid)}</span>
          </div>
        )}

        {!isRepeat && takesPayment && (
          <div className="grid gap-3">
            <p className="text-sm font-semibold">Payment now</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="enroll-amount" required>
                    Amount
                  </Label>
                  {leftToPay > 0 && (
                    <PillButton className="-my-1 px-2 py-0.5" onClick={() => setAmount(String(leftToPay))}>
                      Full
                    </PillButton>
                  )}
                </div>
                <Input
                  id="enroll-amount"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <FieldError>{amountError}</FieldError>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="enroll-reference">Reference</Label>
                <Input
                  id="enroll-reference"
                  placeholder="Transaction ID"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              </div>
            </div>
            <AccountChips value={account} onChange={setAccount} />
          </div>
        )}

        {!isRepeat && pending && needsPayment && !takesPayment && <FieldError>Record a payment first.</FieldError>}

        {!isRepeat &&
          showDue &&
          (split ? (
            <div className="grid gap-2 border-t pt-3">
              <DuePartsEditor total={balance} parts={parts} onChange={setParts} />
              <div>
                <Button variant="ghost" size="sm" className="-ml-2" onClick={() => setSplit(false)}>
                  One due date
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <Label htmlFor="enroll-due" className="text-sm font-normal">
                Balance <span className="font-semibold tabular-nums">{formatNPR(balance)}</span> due on
              </Label>
              <div className="flex items-center gap-1">
                <Input
                  id="enroll-due"
                  type="date"
                  className="w-40"
                  value={dueOn}
                  onChange={(e) => setDueOn(e.target.value)}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setParts(splitEvenly(balance, 2, dueOn));
                    setSplit(true);
                  }}
                >
                  Split
                </Button>
              </div>
            </div>
          ))}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={saving} disabled={!valid || saving} onClick={() => void submit()}>
          {isRepeat ? "Add as repeat" : saveOnly ? "Save" : "Confirm"}
        </Button>
      </DialogFooter>

      {courseObj && (
        <CourseFormDialog open={coursePriceOpen} onOpenChange={setCoursePriceOpen} course={courseObj} />
      )}
    </>
  );
}
