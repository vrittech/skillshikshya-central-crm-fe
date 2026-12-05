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
import { useRole } from "@/context/role";
import { useCourseBatches } from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useLeadOptions } from "@/hooks/use-lead-options";
import {
  useAddEnrollment,
  useConfirmEnrollment,
  useEnroll,
  useLeadEnrollments,
  useUpdateEnrollment,
} from "@/hooks/use-leads";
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
}

/**
 * Convert to student in one step: course, batch, fee less one discount, and
 * the first payment. Confirm makes the lead a student. Someone who can't take
 * payments saves it as pending, and someone who can confirms it here later.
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
  // Chosen once: a refresh after a save must not swap the form under the user.
  const chosen = useRef<ApiEnrollment | null | undefined>(undefined);
  if (lookUp != null && isLoading) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{props.converted ? "Enroll in a course" : "Convert to student"}</DialogTitle>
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

function EnrollForm({
  pending,
  leadId: presetLead,
  leadName,
  primaryCourseId,
  converted,
  allowLeadPick,
  onClose,
  onDone,
}: EnrollDialogProps & { pending: ApiEnrollment | null }) {
  const { can } = useRole();
  const canCreate = can("enrollment.create");
  const canManage = can("enrollment.manage");
  const canPay = can("payment.record");

  // The lead
  const pickLead = !!allowLeadPick && presetLead == null && !pending;
  const [pickedLead, setPickedLead] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const leadOptionsQ = useLeadOptions(pickLead ? leadSearch : "");
  const leadId = presetLead ?? pending?.lead ?? (pickedLead ? Number(pickedLead) : undefined);

  // Course and batch (fixed on a pending enrollment)
  const coursesQ = useCourses(1, 100, "");
  const courses = useMemo(() => coursesQ.data?.results ?? [], [coursesQ.data]);
  const [course, setCourse] = useState<number | undefined>(pending?.course ?? primaryCourseId ?? undefined);
  const [batch, setBatch] = useState<number | undefined>(pending?.batch ?? undefined);
  const batchesQ = useCourseBatches(
    { course, page_size: 100, is_active: true, status: ["upcoming", "running"] },
    !pending && course != null,
  );
  const batches = useMemo(() => batchesQ.data?.results ?? [], [batchesQ.data]);
  const chosenBatch = batches.find((b) => b.id === batch);

  // The price: listed fee less one discount
  const listed = pending ? Number(pending.listed_fee) : Number(courses.find((c) => c.id === course)?.full_amount ?? 0);
  const priceOpen = !pending || Number(pending.total_paid ?? 0) === 0;
  const savedDiscount = pending ? round(Number(pending.listed_fee) - Number(pending.agreed_amount)) : 0;
  const [discount, setDiscount] = useState(savedDiscount ? String(savedDiscount) : "");
  const discountN = Number(discount || 0);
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
  const needsPayment = total - Number(pending?.discounts_total ?? 0) > 0 && netPaid <= 0;
  const canConfirm = pending ? canManage : canCreate && canManage;
  const takesPayment = needsPayment && canPay && canConfirm;
  // Someone who can't take money saves the enrollment as pending.
  const saveOnly = !pending && canCreate && (!canConfirm || (needsPayment && !takesPayment));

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
  const showDue = !saveOnly && total > 0 && balance > 0;
  const dueParts: ApiDuePart[] = showDue ? (split ? parts : [{ due_on: dueOn, amount: String(balance) }]) : [];
  const dueOk = !showDue || (split ? partsAreValid(parts, balance) : !!dueOn);

  const blocked = pending ? !canManage || (needsPayment && !takesPayment) : !canCreate;
  const valid =
    leadId != null &&
    course != null &&
    !discountError &&
    !blocked &&
    (saveOnly || ((!takesPayment || (amountN > 0 && !amountError && account != null)) && dueOk));

  const enroll = useEnroll(leadId);
  const addEnrollment = useAddEnrollment(leadId);
  const update = useUpdateEnrollment(leadId);
  const confirm = useConfirmEnrollment();
  const saving = enroll.isPending || addEnrollment.isPending || update.isPending || confirm.isPending;

  function done() {
    onClose();
    onDone?.();
  }

  async function submit() {
    if (!valid || leadId == null) return;
    const price = { standard_discount: String(discountN), additional_discount: "0", agreed_amount: String(total) };
    const firstPayment =
      takesPayment && account != null
        ? { amount: String(amountN), account, transaction_reference: reference.trim() || undefined }
        : undefined;
    const dueDates = dueParts.length ? dueParts : undefined;
    if (!pending) {
      const payload = { course, batch: batch ?? null, enrollment_date: localToday(), ...price };
      if (saveOnly) addEnrollment.mutate(payload, { onSuccess: done });
      else enroll.mutate({ payload, firstPayment, dueDates }, { onSuccess: done });
      return;
    }
    if (priceOpen && discountN !== savedDiscount) {
      try {
        await update.mutateAsync({ id: pending.id, payload: price });
      } catch {
        return; // the hook shows the error
      }
    }
    confirm.mutate({ leadId, id: pending.id, dueDates, firstPayment }, { onSuccess: done });
  }

  const about = [
    leadName ?? pending?.lead_name,
    pending ? [pending.course_name, pending.batch_name].filter(Boolean).join(" · ") : null,
  ].filter(Boolean);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{converted ? "Enroll in a course" : "Convert to student"}</DialogTitle>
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
              <Label htmlFor="enroll-batch">Batch</Label>
              <Select
                value={batch != null ? String(batch) : undefined}
                onValueChange={(v) => setBatch(Number(v))}
                disabled={course == null || batchesQ.isLoading}
              >
                <SelectTrigger id="enroll-batch" className="min-w-0 [&>span]:truncate">
                  <SelectValue placeholder={course == null ? "Select a course first" : "Select batch"} />
                </SelectTrigger>
                <SelectContent>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b)}>
                      {batchOption(b)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {chosenBatch && takesNoOne(chosenBatch) && (
                <FieldError>{chosenBatch.capacity == null ? "This batch has no seats set." : "This batch is full."}</FieldError>
              )}
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="enroll-fee">Listed fee</Label>
            <Input id="enroll-fee" value={formatNPR(listed)} readOnly disabled />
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
              disabled={!priceOpen}
              onChange={(e) => setDiscount(e.target.value)}
            />
            <FieldError>{discountError}</FieldError>
          </div>
        </div>

        <div className="bg-muted/60 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2.5">
          <span className="text-muted-foreground text-sm">Total to receive</span>
          <span className="font-headline text-xl font-semibold tabular-nums">{formatNPR(total)}</span>
        </div>

        {pending && netPaid > 0 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">Paid</span>
            <span className="font-semibold tabular-nums">{formatNPR(netPaid)}</span>
          </div>
        )}

        {takesPayment && (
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

        {pending && needsPayment && !takesPayment && <FieldError>Record a payment first.</FieldError>}

        {showDue &&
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
          {saveOnly ? "Save" : "Confirm"}
        </Button>
      </DialogFooter>
    </>
  );
}
