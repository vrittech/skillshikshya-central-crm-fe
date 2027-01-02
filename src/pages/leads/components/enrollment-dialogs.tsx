import { ChevronDown, GraduationCap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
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
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import { ShiftChips } from "@/components/shift-chips";
import { useCourseBatches } from "@/hooks/use-batches";
import { useLeadOptions } from "@/hooks/use-lead-options";
import { useAddPayment, useLeadEnrollments, useUpdateEnrollment } from "@/hooks/use-leads";
import type { ApiEnrollment, ApiEnrollmentPayload, ApiPaymentPayload } from "@/types/leads-api";
import { formatDateToNepalIso, formatNPR, toNepalIso } from "@/lib/leads-format";
import { fieldErrorsOf } from "@/lib/api";
import { batchOption, localToday, takesNoOne } from "@/lib/seats";
import { EnrollDialog } from "./enroll-dialog";
import { lastAccount } from "@/lib/last-account";
import { AccountChips, PillButton } from "./payment-fields";

const round = (n: number) => Math.round(n * 100) / 100;

/** A short error under a field. */
function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return <p className="text-destructive text-xs">{children}</p>;
}

/** Why a payment amount can't be taken, by the server's rules. `available`: left to pay, less what is pending. */
function paymentAmountError(amount: string, available: number | null, pending: number) {
  if (!(Number(amount) > 0)) return "Amount must be more than 0.";
  if (!/^\d*\.?\d{0,2}$/.test(amount.trim())) return "Use at most 2 decimal places.";
  if (available != null && Number(amount) > available) {
    return `More than can be taken now (${formatNPR(available)}${pending > 0 ? `, with ${formatNPR(pending)} pending` : ""})`;
  }
  return null;
}

/**
 * Edit an enrollment. New enrollments are made with Convert to student
 * (EnrollDialog). The price is the listed fee less one discount, and it can
 * change only while the enrollment is pending and unpaid.
 */
export function EnrollmentDialog({
  open,
  onClose,
  leadId,
  enrollment,
}: {
  open: boolean;
  onClose: () => void;
  leadId?: number;
  enrollment: ApiEnrollment | null;
}) {
  return (
    <Dialog open={open && enrollment != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {open && enrollment && (
          <EditEnrollmentForm key={enrollment.id} leadId={leadId} enrollment={enrollment} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditEnrollmentForm({
  leadId,
  enrollment,
  onClose,
}: {
  leadId?: number;
  enrollment: ApiEnrollment;
  onClose: () => void;
}) {
  const wasPending = enrollment.status === "pending";
  // The price can change until the enrollment is confirmed or something is paid.
  const priceLocked = !(wasPending && Number(enrollment.total_paid ?? 0) === 0);
  // Once confirmed, the course and the money batch are fixed.
  const seatLocked = !wasPending;

  const [course, setCourse] = useState<number>(enrollment.course);
  const [batch, setBatch] = useState<number | null>(enrollment.batch);
  const [shift, setShift] = useState(enrollment.shift != null ? String(enrollment.shift) : "");
  const [date, setDate] = useState(enrollment.enrollment_date ?? localToday());
  const [remarks, setRemarks] = useState(enrollment.remarks ?? "");
  const savedDiscount = round(Number(enrollment.listed_fee) - Number(enrollment.agreed_amount));
  const [discount, setDiscount] = useState(savedDiscount ? String(savedDiscount) : "");

  const coursesQ = useCourses(1, 100, "");
  const courses = useMemo(() => coursesQ.data?.results ?? [], [coursesQ.data]);
  // Closed batches take no one new, so they are not offered.
  const batchesQ = useCourseBatches(
    {
      course,
      page_size: 100,
      is_active: true,
      status: ["upcoming", "running"],
    },
    !seatLocked,
  );
  const batches = useMemo(() => batchesQ.data?.results ?? [], [batchesQ.data]);
  const chosenBatch = batches.find((b) => b.id === batch);
  // The saved batch may be closed or inactive now; still show its name.
  const savedBatchMissing = enrollment.batch != null && !batches.some((b) => b.id === enrollment.batch);

  // A new course brings its own price; the server sets it the same way.
  const listed =
    course !== enrollment.course
      ? Number(courses.find((c) => c.id === course)?.full_amount ?? 0)
      : Number(enrollment.listed_fee);
  const discountN = Number(discount || 0);
  const discountError = priceLocked
    ? null
    : discountN < 0
      ? "Can't be below 0"
      : discountN > listed
        ? `More than the listed fee (${formatNPR(listed)})`
        : null;
  const total = priceLocked ? Number(enrollment.agreed_amount) : Math.max(round(listed - discountN), 0);

  const update = useUpdateEnrollment(leadId);

  function submit() {
    if (!date) {
      toast.error("Pick the enrollment date.");
      return;
    }
    const payload: ApiEnrollmentPayload = {
      course,
      batch,
      ...(seatLocked ? {} : { shift: shift ? Number(shift) : null }),
      enrollment_date: date,
      remarks,
      ...(priceLocked
        ? {}
        : { standard_discount: String(discountN), additional_discount: "0", agreed_amount: String(total) }),
    };
    update.mutate({ id: enrollment.id, payload }, { onSuccess: onClose });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit enrollment</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="edit-enrollment-course" required>
            Course
          </Label>
          <Select
            disabled={seatLocked}
            value={String(course)}
            onValueChange={(v) => {
              setCourse(Number(v));
              setBatch(null);
            }}
          >
            <SelectTrigger id="edit-enrollment-course" className="min-w-0 [&>span]:truncate">
              <SelectValue placeholder={enrollment.course_name ?? "Select course"} />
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
          <Label htmlFor="edit-enrollment-batch">Batch</Label>
          <Select
            value={batch != null ? String(batch) : undefined}
            onValueChange={(v) => {
              setBatch(Number(v));
              setShift("");
            }}
            disabled={seatLocked || batchesQ.isLoading}
          >
            <SelectTrigger id="edit-enrollment-batch" className="min-w-0 [&>span]:truncate">
              <SelectValue placeholder="Select batch" />
            </SelectTrigger>
            <SelectContent>
              {savedBatchMissing && enrollment.batch != null && (
                <SelectItem value={String(enrollment.batch)}>
                  {enrollment.batch_name ?? `Batch #${enrollment.batch}`}
                </SelectItem>
              )}
              {batches.map((b) => (
                <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b) && b.id !== enrollment.batch}>
                  {batchOption(b)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!seatLocked && chosenBatch && takesNoOne(chosenBatch) && chosenBatch.id !== enrollment.batch && (
            <FieldError>{chosenBatch.capacity == null ? "This batch has no seats set." : "This batch is full."}</FieldError>
          )}
        </div>
        {!seatLocked && (
          <div className="sm:col-span-2">
            <ShiftChips batch={chosenBatch} value={shift} onChange={setShift} />
          </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="edit-enrollment-date" required>
            Enrollment date
          </Label>
          <Input id="edit-enrollment-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        {/* The price is fixed once confirmed or paid; later changes are money entries with a reason. */}
        <div className="grid gap-2">
          <Label htmlFor="edit-enrollment-fee">Listed fee</Label>
          <Input id="edit-enrollment-fee" value={formatNPR(listed)} readOnly disabled />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="edit-enrollment-discount">Discount</Label>
          <Input
            id="edit-enrollment-discount"
            type="number"
            inputMode="decimal"
            min={0}
            placeholder="0"
            value={discount}
            disabled={priceLocked}
            onChange={(e) => setDiscount(e.target.value)}
          />
          <FieldError>{discountError}</FieldError>
        </div>
        <div className="bg-muted/60 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2.5 sm:col-span-2">
          <span className="text-muted-foreground text-sm">Total to receive</span>
          <span className="font-headline text-xl font-semibold tabular-nums">{formatNPR(total)}</span>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="edit-enrollment-remarks">Remarks</Label>
          <Textarea id="edit-enrollment-remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          loading={update.isPending}
          variant="brand"
          onClick={submit}
          disabled={update.isPending || !!discountError}
        >
          Save changes
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Record a payment. A wrong one is corrected (someone else approves it) or
 * voided from its row. Without a
 * preset enrollment, the lead's enrollments are offered; a lead with none is
 * converted to a student first, which takes the first payment.
 */
export function PaymentDialog({
  open,
  onClose,
  leadId,
  leadName,
  converted,
  primaryCourseId,
  enrollmentApiId,
  allowLeadPick = false,
}: {
  open: boolean;
  onClose: () => void;
  leadId?: number;
  leadName?: string;
  converted?: boolean;
  primaryCourseId?: number | null;
  enrollmentApiId?: number;
  /** Pick the lead in the dialog when none is preset. */
  allowLeadPick?: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        {open && (
          <PaymentForm
            onClose={onClose}
            leadId={leadId}
            leadName={leadName}
            converted={converted}
            primaryCourseId={primaryCourseId}
            enrollmentApiId={enrollmentApiId}
            allowLeadPick={allowLeadPick}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  onClose,
  leadId,
  leadName,
  converted,
  primaryCourseId,
  enrollmentApiId,
  allowLeadPick,
}: {
  onClose: () => void;
  leadId?: number;
  leadName?: string;
  converted?: boolean;
  primaryCourseId?: number | null;
  enrollmentApiId?: number;
  allowLeadPick: boolean;
}) {
  const { can } = useRole();
  const pickLead = allowLeadPick && leadId == null;
  const [pickedLeadId, setPickedLeadId] = useState("");
  const [pickedEnrollmentId, setPickedEnrollmentId] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [enrollOpen, setEnrollOpen] = useState(false);
  const effectiveLeadId = leadId ?? (pickedLeadId ? Number(pickedLeadId) : undefined);
  const effectiveEnrollmentId = enrollmentApiId ?? (pickedEnrollmentId ? Number(pickedEnrollmentId) : undefined);

  const leadOptionsQ = useLeadOptions(pickLead ? leadSearch : "");
  const enrollmentsQ = useLeadEnrollments(effectiveLeadId);
  // Money comes in on an enrollment that is still open.
  const enrollments = enrollmentsQ.enrollments.filter((e) => e.status !== "cancelled");
  const target = enrollmentsQ.enrollments.find((e) => e.id === effectiveEnrollmentId);
  const left = target ? Number(target.remaining_amount) : null;
  // Recorded but not confirmed: still in what is left, but not free for a new payment.
  const pending = target ? Number(target.pending_total) || 0 : 0;
  const available = left != null ? round(left - pending) : null;

  const [amount, setAmount] = useState("");
  // Now in Nepal time, whatever the browser's time zone, so the box shows the time in Nepal.
  const [paidAt, setPaidAt] = useState(() => formatDateToNepalIso(new Date()));
  const [account, setAccount] = useState<number | null>(lastAccount);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  // More discount given with this payment: needs the money entries right too.
  const canDiscount = can("money.adjust");
  const [discountOpen, setDiscountOpen] = useState(false);
  const [discount, setDiscount] = useState("");
  const [discountReason, setDiscountReason] = useState("");
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const discountNum = canDiscount && discountOpen ? Number(discount) || 0 : 0;
  const hasDiscount = discountNum > 0;
  // What can be paid now: what is available, less the discount given with it.
  const leftAfter = available != null && hasDiscount ? round(available - discountNum) : available;
  const discountError =
    canDiscount && discountOpen && discount !== "" && !(Number(discount) > 0)
      ? "A discount must be more than 0."
      : left != null && hasDiscount && discountNum > left
        ? `More than left to pay (${formatNPR(left)})`
        : null;
  const reasonMissing = hasDiscount && !discountReason.trim();
  // Nothing can be taken, whatever the amount.
  const blocked =
    left == null || available == null || available > 0
      ? null
      : left <= 0
        ? "Nothing left to pay"
        : `Pending payments (${formatNPR(pending)}) already cover the ${formatNPR(left)} left to pay. Confirm or void them first.`;
  const amountError =
    blocked ??
    (leftAfter != null && leftAfter <= 0
      ? "Nothing left to pay after the discount. Use Add discount on the enrollment instead."
      : amount
        ? paymentAmountError(amount, leftAfter, pending)
        : null);
  const addPayment = useAddPayment(effectiveLeadId, effectiveEnrollmentId);
  const saving = addPayment.isPending;

  // Pick the enrollment when the lead has just one.
  useEffect(() => {
    if (enrollmentApiId != null || pickedEnrollmentId) return;
    if (enrollments.length === 1) setPickedEnrollmentId(String(enrollments[0].id));
  }, [enrollmentApiId, enrollments, pickedEnrollmentId]);

  function submit() {
    if (!effectiveLeadId || !effectiveEnrollmentId) {
      toast.error("Pick a lead and its enrollment first.");
      return;
    }
    if (!(Number(amount) > 0)) {
      toast.error("Enter the amount.");
      return;
    }
    if (account == null) {
      toast.error("Pick an account.");
      return;
    }
    if (reasonMissing) {
      toast.error("Say why the discount is given.");
      return;
    }
    const payload: ApiPaymentPayload = {
      amount,
      payment_date: paidAt,
      account,
      status: "successful",
      transaction_reference: reference.trim(),
      notes: notes.trim(),
      ...(hasDiscount ? { discount: String(discountNum), discount_reason: discountReason.trim() } : {}),
    };
    setServerErrors({});
    addPayment.mutate(payload, { onSuccess: onClose, onError: (e) => setServerErrors(fieldErrorsOf(e)) });
  }

  const noEnrollments = effectiveLeadId != null && !enrollmentsQ.isLoading && enrollments.length === 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Record payment</DialogTitle>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {pickLead && (
          <div className="grid gap-2 sm:col-span-2">
            <Label required>Lead</Label>
            <Combobox
              value={pickedLeadId}
              onChange={(v) => {
                setPickedLeadId(v);
                setPickedEnrollmentId("");
              }}
              onSearchChange={setLeadSearch}
              options={leadOptionsQ.options}
              loading={leadOptionsQ.isLoading && !!leadSearch}
              placeholder="Search leads by name or phone…"
              searchPlaceholder="Type to search…"
              emptyText="No leads match."
            />
          </div>
        )}
        {enrollmentApiId == null && enrollments.length > 1 && (
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="payment-enrollment" required>
              Enrollment
            </Label>
            <Select value={pickedEnrollmentId || undefined} onValueChange={setPickedEnrollmentId}>
              <SelectTrigger id="payment-enrollment">
                <SelectValue placeholder="Select enrollment" />
              </SelectTrigger>
              <SelectContent>
                {enrollments.map((e) => (
                  <SelectItem key={e.id} value={String(e.id)}>
                    {e.course_name ?? "Course"}
                    {e.batch_name ? ` — ${e.batch_name}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {enrollmentApiId == null && enrollments.length === 1 && (
          <p className="text-muted-foreground text-sm sm:col-span-2">
            {[enrollments[0].course_name, enrollments[0].batch_name].filter(Boolean).join(" · ")}
          </p>
        )}
        {left != null && pending > 0 && (
          <dl className="bg-muted/50 grid grid-cols-3 gap-2 rounded-lg border p-3 text-xs sm:col-span-2">
            {[
              ["Remaining to pay", left],
              ["Pending payments", pending],
              ["Available to collect", Math.max(available ?? 0, 0)],
            ].map(([name, value]) => (
              <div key={name}>
                <dt className="text-muted-foreground">{name}</dt>
                <dd className="mt-0.5 text-sm font-semibold tabular-nums">{formatNPR(Number(value))}</dd>
              </div>
            ))}
          </dl>
        )}
        {noEnrollments ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed p-3 sm:col-span-2">
            <p className="text-muted-foreground text-sm">Not enrolled yet</p>
            {can("enrollment.create") && (
              <Button size="sm" variant="outline" onClick={() => setEnrollOpen(true)}>
                <GraduationCap /> Convert to student
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="payment-amount" required>
                  Amount
                </Label>
                {leftAfter != null && leftAfter > 0 && (
                  <PillButton className="-my-1 px-2 py-0.5" onClick={() => setAmount(String(leftAfter))}>
                    Full
                  </PillButton>
                )}
              </div>
              <Input
                id="payment-amount"
                type="number"
                inputMode="decimal"
                min={0}
                value={amount}
                disabled={!!blocked}
                aria-invalid={!!(amountError || serverErrors.amount)}
                aria-describedby="payment-amount-hint"
                onChange={(e) => {
                  setAmount(e.target.value);
                  setServerErrors((p) => ({ ...p, amount: "" }));
                }}
              />
              <div id="payment-amount-hint" aria-live="polite">
                {amountError || serverErrors.amount ? (
                  <FieldError>{amountError || serverErrors.amount}</FieldError>
                ) : (
                  left != null &&
                  leftAfter != null && (
                    <p className="text-muted-foreground text-xs">
                      {pending > 0
                        ? `${formatNPR(available)} can be taken now (${formatNPR(pending)} pending)`
                        : `Left to pay ${formatNPR(left)}`}
                      {hasDiscount && <> → after discount {formatNPR(leftAfter)}</>}
                    </p>
                  )
                )}
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="payment-reference">Reference</Label>
              <Input
                id="payment-reference"
                placeholder="Transaction ID"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
            {canDiscount && (
              <div className="rounded-lg border sm:col-span-2">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium"
                  aria-expanded={discountOpen}
                  onClick={() => setDiscountOpen((o) => !o)}
                >
                  <span>
                    Add discount
                    {hasDiscount && (
                      <span className="text-muted-foreground ml-2 font-normal">{formatNPR(discountNum)}</span>
                    )}
                  </span>
                  <ChevronDown className={`size-4 transition-transform ${discountOpen ? "rotate-180" : ""}`} />
                </button>
                {discountOpen && (
                  <div className="grid gap-4 border-t p-3 sm:grid-cols-2">
                    <div className="grid gap-2">
                      <Label htmlFor="payment-discount">Discount amount</Label>
                      <Input
                        id="payment-discount"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        value={discount}
                        onChange={(e) => {
                          setDiscount(e.target.value);
                          setServerErrors((p) => ({ ...p, discount: "" }));
                        }}
                      />
                      <FieldError>{discountError || serverErrors.discount}</FieldError>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor="payment-discount-reason" required={hasDiscount}>
                        Reason
                      </Label>
                      <Input
                        id="payment-discount-reason"
                        placeholder="Why the discount is given"
                        value={discountReason}
                        onChange={(e) => {
                          setDiscountReason(e.target.value);
                          setServerErrors((p) => ({ ...p, discount_reason: "" }));
                        }}
                      />
                      <FieldError>{serverErrors.discount_reason}</FieldError>
                    </div>
                    <p className="text-muted-foreground text-xs sm:col-span-2">
                      Saved as a discount money entry, with the reason, before the payment.
                    </p>
                  </div>
                )}
              </div>
            )}
            <div className="sm:col-span-2">
              <AccountChips value={account} onChange={setAccount} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="payment-date" required>
                Date
              </Label>
              <Input
                id="payment-date"
                type="datetime-local"
                value={paidAt.slice(0, 16)}
                onChange={(e) => setPaidAt(toNepalIso(e.target.value))}
              />
              {serverErrors.payment_date ? <FieldError>{serverErrors.payment_date}</FieldError> : null}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="payment-notes">Notes</Label>
              <Input id="payment-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        {!noEnrollments && (
          <Button
            loading={saving}
            variant="brand"
            onClick={submit}
            disabled={
              saving || !!amountError || !!discountError || reasonMissing || !effectiveEnrollmentId || account == null
            }
          >
            Record payment
          </Button>
        )}
      </DialogFooter>

      {/* Nested, so closing it after a save closes this dialog too. */}
      <EnrollDialog
        open={enrollOpen}
        onClose={() => setEnrollOpen(false)}
        onDone={onClose}
        leadId={effectiveLeadId}
        leadName={leadName}
        converted={converted}
        primaryCourseId={primaryCourseId}
      />
    </>
  );
}
