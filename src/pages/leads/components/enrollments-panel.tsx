import {
  Ban,
  BadgeCheck,
  CalendarClock,
  ChevronRight,
  Coins,
  FileText,
  Link2,
  MoreHorizontal,
  PencilLine,
  Plus,
  Repeat,
  Shuffle,
  Receipt,
  RefreshCw,
  RotateCcw,
  Send,
  UserCog,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ChipPicker } from "@/components/chips";
import { JoinBadge, RepeatBadge } from "@/components/join-badge";
import { ReasonDialog } from "@/components/reason-dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { useRole } from "@/context/role";
import { CertificateLine } from "./certificate-line";
import { ChangeDialog } from "./change-dialog";
import { RepeatDialog } from "./repeat-dialog";
import {
  useChangeEnrollmentStatus,
  useEnrollmentHistory,
  useEnrollmentPayments,
  useEnrollmentStatusAction,
  useLeadEnrollments,
  useLeadPayments,
  useMakeFeeInvoice,
  useSendReminder,
} from "@/hooks/use-leads";
import { daysText, dueSummary } from "@/lib/due-dates";
import { copyText } from "@/lib/clipboard";
import { changeText } from "@/lib/history-format";
import { correctionHistoryParts } from "@/lib/payment-corrections";
import { formatDate, formatDateTime, formatNPR } from "@/lib/leads-format";
import { canSit, courseChangeBlock, enrolledBatchIfDifferent, seatText } from "@/lib/seats";
import { cn } from "@/lib/utils";
import type {
  ApiEnrollment,
  ApiEnrollmentStatus,
  ApiPayment,
  ApiPaymentStatus,
  ApiSeatAction,
} from "@/types/leads-api";
import { AdjustmentDialog } from "./adjustment-dialog";
import { ChangeAgentDialog } from "./agent-select";
import { ChangeDueDatesDialog, DueDatesList, ReminderList } from "./due-dates";
import { EnrollDialog } from "./enroll-dialog";
import { EnrollmentDialog, PaymentDialog } from "./enrollment-dialogs";
import { PaymentActions } from "./payment-actions";
import { CorrectedBadge, RejectedCorrectionNote } from "./payment-correction-marks";
import { CorrectionWaitingBadge } from "./payment-fields";
import { SeatDialog, SeatHistoryList, SeatMenuItems } from "./seat-actions";
import { TeamsLicenceLine } from "./teams-licence";

/* ------------------------------------------------------------ status tones */

const ENROLLMENT_TONE: Record<ApiEnrollmentStatus, string> = {
  pending: "bg-amber-500/15 text-amber-700",
  confirmed: "bg-sky-500/15 text-sky-700",
  active: "bg-emerald-500/15 text-emerald-700",
  completed: "bg-brand-fixed-dim/25 text-brand-container",
  cancelled: "bg-muted text-muted-foreground",
  dropped_out: "bg-destructive/10 text-destructive",
  transferred: "bg-violet-500/15 text-violet-700",
};

const PAYMENT_TONE: Record<ApiPaymentStatus, string> = {
  successful: "bg-emerald-500/15 text-emerald-700",
  pending: "bg-amber-500/15 text-amber-700",
  failed: "bg-destructive/10 text-destructive",
  refunded: "bg-sky-500/15 text-sky-700",
  voided: "bg-muted text-muted-foreground",
};

function label(s: string) {
  return s.replace(/_/g, " ");
}

/** Statuses Change status can set. Confirm, Cancel and Reinstate are their own actions. */
const STATUS_CHOICES: ApiEnrollmentStatus[] = [
  "confirmed",
  "active",
  "completed",
  "dropped_out",
  "transferred",
];

function ChangeStatusDialog({
  leadId,
  enrollment,
  open,
  onClose,
}: {
  leadId: number;
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
}) {
  const change = useChangeEnrollmentStatus(leadId);
  const [status, setStatus] = useState<ApiEnrollmentStatus | "">("");

  useEffect(() => {
    if (open) setStatus("");
  }, [open]);

  return (
    <ReasonDialog
      open={open}
      onClose={onClose}
      title="Change status"
      description={enrollment.course_name ?? undefined}
      confirmLabel="Change status"
      destructive={status === "dropped_out"}
      pending={change.isPending}
      confirmDisabled={!status}
      onConfirm={(reason) =>
        status &&
        change.mutate({ id: enrollment.id, status, reason }, { onSuccess: onClose })
      }
    >
      <div className="grid gap-2">
        <Label required>Status</Label>
        <Select value={status} onValueChange={(v) => setStatus(v as ApiEnrollmentStatus)}>
          <SelectTrigger>
            <SelectValue placeholder="Select status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_CHOICES.filter((s) => s !== enrollment.status).map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {label(s)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </ReasonDialog>
  );
}

type MoneyChoice = "void" | "keep";

const MONEY_CHOICES: { value: MoneyChoice; label: string }[] = [
  { value: "void", label: "Void payments" },
  { value: "keep", label: "Keep payments" },
];

/** Cancel with a reason. When it has payments, they are voided too unless Keep payments is picked. */
function CancelEnrollmentDialog({
  leadId,
  enrollment,
  open,
  onClose,
}: {
  leadId?: number;
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
}) {
  const cancel = useEnrollmentStatusAction(leadId);
  const { payments, isLoading } = useEnrollmentPayments(open ? leadId : undefined, enrollment.id);
  const hasMoney = payments.some((p) => p.status === "successful" || p.status === "pending");
  const [money, setMoney] = useState<MoneyChoice>("void");

  useEffect(() => {
    if (open) setMoney("void");
  }, [open]);

  return (
    <ReasonDialog
      open={open}
      onClose={onClose}
      title="Cancel enrollment"
      description={enrollment.course_name ?? undefined}
      confirmLabel="Cancel enrollment"
      destructive
      pending={cancel.isPending}
      confirmDisabled={isLoading}
      onConfirm={(reason) =>
        cancel.mutate(
          { id: enrollment.id, action: "cancel", reason, voidPayments: hasMoney && money === "void" },
          { onSuccess: onClose },
        )
      }
    >
      {hasMoney && (
        <div className="grid gap-2">
          <Label required>Payments</Label>
          <ChipPicker<MoneyChoice>
            options={MONEY_CHOICES}
            value={money}
            onChange={(v) => v && setMoney(v)}
          />
        </div>
      )}
    </ReasonDialog>
  );
}

function StatusPill({ status }: { status: ApiEnrollmentStatus }) {
  return (
    <span
      className={cn(
        "rounded-full px-3 py-1 text-xs font-medium capitalize",
        ENROLLMENT_TONE[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {label(status)}
    </span>
  );
}

function PaymentPill({ status }: { status: ApiPaymentStatus }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
        PAYMENT_TONE[status] ?? "bg-muted text-muted-foreground",
      )}
    >
      {status}
    </span>
  );
}

/** Why and by whom a payment was voided. */
function VoidNote({ payment: p }: { payment: ApiPayment }) {
  if (p.status !== "voided" || !p.void_reason) return null;
  return (
    <p className="text-muted-foreground mt-0.5 text-xs">
      Voided{p.voided_by_name ? ` by ${p.voided_by_name}` : ""}
      {p.voided_at ? ` on ${formatDateTime(p.voided_at)}` : ""}: “{p.void_reason}”
    </p>
  );
}

function Fee({ label: l, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-dashed py-1.5 last:border-0">
      <span className="text-muted-foreground text-xs">{l}</span>
      <span className={cn("text-sm", strong ? "font-semibold" : "font-medium")}>{value}</span>
    </div>
  );
}

/* ------------------------------------------- payments nested in enrollment */

function EnrollmentPayments({ leadId, enrollment }: { leadId?: number; enrollment: ApiEnrollment }) {
  const { can } = useRole();
  const { payments, isLoading } = useEnrollmentPayments(leadId, enrollment.id);

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (!payments.length)
    return <p className="text-muted-foreground py-3 text-sm">No payments recorded yet.</p>;

  return (
    <ul className="divide-border divide-y">
      {payments.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className={cn("text-sm font-medium", p.status === "voided" && "line-through")}>
              {formatNPR(Number(p.amount))}
            </p>
            <p className="text-muted-foreground truncate text-xs">
              {formatDateTime(p.payment_date)} · {p.account_name || label(p.payment_method ?? "")} ·{" "}
              {p.transaction_reference || "no ref"}
              {p.received_by_name ? ` · by ${p.received_by_name}` : ""}
            </p>
            {p.notes && <p className="text-muted-foreground mt-0.5 text-xs italic">{p.notes}</p>}
            <VoidNote payment={p} />
            <RejectedCorrectionNote change={p.my_rejected_change} />
          </div>
          <div className="flex flex-wrap shrink-0 items-center justify-end gap-1.5">
            {p.pending_change != null && <CorrectionWaitingBadge />}
            <CorrectedBadge correction={p.latest_correction} />
            <PaymentPill status={p.status} />
            {can("payment.manage") && leadId != null && (
              <PaymentActions
                leadId={leadId}
                enrollmentId={enrollment.id}
                paymentId={p.id}
                status={p.status}
                amount={Number(p.amount)}
                paymentDate={p.payment_date}
                reference={p.transaction_reference}
                notes={p.notes}
                receiptNumber={p.receipt_number}
                accountId={p.account}
                accountName={p.account_name}
                pendingChange={p.pending_change}
                pendingChangeBy={p.pending_change_by}
                remainingAmount={Number(enrollment.remaining_amount)}
                pendingTotal={Number(enrollment.pending_total ?? 0)}
              />
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------------------- reason trail of enrollment */

function EnrollmentHistoryList({ leadId, enrollment }: { leadId?: number; enrollment: ApiEnrollment }) {
  const { history, isLoading } = useEnrollmentHistory(leadId, enrollment.id);
  const hasCorrection = history.some((h) => h.action === "correct_payment");
  const accountsQ = usePaymentAccounts(hasCorrection);

  if (isLoading) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (!history.length)
    return <p className="text-muted-foreground py-3 text-sm">No changes recorded yet.</p>;

  return (
    <ul className="divide-border divide-y">
      {history.map((h) => {
        const correction =
          h.action === "correct_payment"
            ? correctionHistoryParts(h.before, h.after, accountsQ.data?.results ?? [])
            : null;
        return (
          <li key={h.id} className="py-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium">{h.action_display}</p>
              <p className="text-muted-foreground text-xs">
                {formatDateTime(h.created_at)}
                {h.performed_by_name ? ` · by ${h.performed_by_name}` : ""}
              </p>
            </div>
            <p className="mt-0.5 text-sm">“{h.reason}”</p>
            {correction ? (
              <>
                {correction.rows.map((row) => (
                  <p key={row.field} className="mt-0.5 text-xs break-words">
                    <span className="font-medium">{row.label}:</span>{" "}
                    <span className="text-muted-foreground line-through decoration-muted-foreground/50">
                      {row.before}
                    </span>{" "}
                    <span aria-hidden>→</span> <span className="font-medium">{row.after}</span>
                  </p>
                ))}
                {(correction.askedBy || correction.approvedBy) && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {correction.askedBy ? `Asked by ${correction.askedBy}` : ""}
                    {correction.askedBy && correction.approvedBy ? " · " : ""}
                    {correction.approvedBy ? `Approved by ${correction.approvedBy}` : ""}
                  </p>
                )}
              </>
            ) : (
              (Object.keys(h.before ?? {}).length > 0 || Object.keys(h.after ?? {}).length > 0) && (
                <p
                  className={cn(
                    "text-muted-foreground mt-0.5 text-xs",
                    // A Teams account is an email: keep its case.
                    !("teams_account" in (h.after ?? {})) && "capitalize",
                  )}
                >
                  {changeText(h.before, h.after)}
                </p>
              )
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------- enrollment card */

type Section = "fee" | "payments" | "due" | "reminders" | "seats" | "history";

const SECTION_LABEL: Record<Section, string> = {
  fee: "Fee details",
  payments: "Payments",
  due: "Due dates",
  reminders: "Reminders",
  seats: "Batch history",
  history: "History",
};

function Stat({ label: l, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="min-w-0 px-3 py-2.5">
      <p className="text-muted-foreground truncate text-xs">{l}</p>
      <p className={cn("mt-0.5 truncate text-base font-semibold tabular-nums", tone)}>{value}</p>
    </div>
  );
}

/** A section that opens and closes, with a short summary on the right. */
function SectionRow({
  title,
  summary,
  summaryTone,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary?: string | null;
  summaryTone?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div className="border-t">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="hover:bg-muted/40 flex w-full items-center gap-2 px-4 py-3 text-left transition-colors"
      >
        <ChevronRight
          className={cn(
            "text-muted-foreground size-4 shrink-0 transition-transform",
            open && "rotate-90",
          )}
        />
        <span className="text-sm font-medium">{title}</span>
        {summary && (
          <span
            className={cn("text-muted-foreground ml-auto min-w-0 truncate text-xs", summaryTone)}
          >
            {summary}
          </span>
        )}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

const NOTE_LINK = "text-foreground font-medium hover:underline";

/** Where the money of this enrollment sits: repeat, OTJ, changed course. */
function EnrollmentNotes({ enrollment: e, credits }: { enrollment: ApiEnrollment; credits: number }) {
  const notes: ReactNode[] = [];
  if (e.ledger_repeat) notes.push(<>Enrolled before the CRM · free repeat seat</>);
  if (e.is_repeat && e.repeat_of != null) {
    notes.push(
      <>
        Fee on{" "}
        <Link to={`/enrollments/${e.repeat_of}`} className={NOTE_LINK}>
          {e.repeat_of_batch_name ?? "the first enrollment"}
        </Link>
      </>,
    );
  }
  if (e.join_type === "otj") {
    notes.push(
      e.otj ? (
        <>
          Paid by partner ·{" "}
          <Link to={`/otj/partners/${e.otj.partner}`} className={NOTE_LINK}>
            {e.otj.partner_name}
          </Link>{" "}
          ·{" "}
          <Link to={`/otj/batches/${e.otj.otj_batch}`} className={NOTE_LINK}>
            {e.otj.otj_batch_name}
          </Link>
        </>
      ) : (
        "Paid by partner"
      ),
    );
  }
  if (e.changed_from != null && e.changed_from_course_name) {
    notes.push(
      <>
        {credits > 0 ? `${formatNPR(credits)} paid on ` : "Changed from "}
        <Link to={`/enrollments/${e.changed_from}`} className={NOTE_LINK}>
          {e.changed_from_course_name}
        </Link>
      </>,
    );
  }
  if (e.changed_to) {
    notes.push(
      <>
        Changed to{" "}
        <Link to={`/enrollments/${e.changed_to.id}`} className={NOTE_LINK}>
          {e.changed_to.course_name}
        </Link>
      </>,
    );
  }
  const repeats = (e.repeats ?? []).filter((r) => r.status !== "cancelled");
  if (repeats.length) {
    notes.push(
      <>
        Repeat {repeats.length === 1 ? "seat" : "seats"}:{" "}
        {repeats.map((r, i) => (
          <span key={r.id}>
            {i > 0 && ", "}
            <Link to={`/enrollments/${r.id}`} className={NOTE_LINK}>
              {r.batch_name ?? "No batch"}
            </Link>
          </span>
        ))}
      </>,
    );
  }
  if (!notes.length) return null;
  return (
    <ul className="text-muted-foreground mt-1 grid gap-0.5 text-xs">
      {notes.map((n, i) => (
        <li key={i}>{n}</li>
      ))}
    </ul>
  );
}

/**
 * One enrollment: what is owed and paid up top, everything else in sections
 * that open on click. On its own page (`page`) every section starts open.
 */
export function EnrollmentCard({
  leadId,
  enrollment,
  canManage,
  onEdit,
  page = false,
}: {
  leadId?: number;
  enrollment: ApiEnrollment;
  canManage: boolean;
  onEdit: () => void;
  page?: boolean;
}) {
  const { can } = useRole();
  // A repeat seat has no fee of its own (it is on the first enrollment); an OTJ seat is paid by the partner.
  const isRepeat = !!enrollment.is_repeat;
  const isOtj = enrollment.join_type === "otj";
  const noMoney = isRepeat || isOtj;
  const canPay = can("payment.record") && !noMoney;
  const canAdjust = can("money.adjust") && !noMoney;
  const [payOpen, setPayOpen] = useState(false);
  const [changeOpen, setChangeOpen] = useState(false);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const canChange =
    canManage &&
    leadId != null &&
    !enrollment.changed_to &&
    (canSit(enrollment) || !courseChangeBlock(enrollment));
  // A Ledger repeat seat has no first enrollment here, so it is the one to repeat from.
  const canRepeat =
    canManage && leadId != null && (!isRepeat || !!enrollment.ledger_repeat) && canSit(enrollment);
  const sections: Section[] = [
    ...(noMoney ? [] : (["fee"] as const)),
    ...(can("payment.view") && !noMoney ? (["payments"] as const) : []),
    ...(canSit(enrollment) && !noMoney ? (["due", "reminders"] as const) : []),
    ...(canSit(enrollment) || !!enrollment.placements?.length ? (["seats"] as const) : []),
    "history",
  ];
  const [openSections, setOpenSections] = useState<Section[]>(page ? sections : []);
  const isOpen = (s: Section) => openSections.includes(s);
  const toggle = (s: Section) =>
    setOpenSections((open) => (open.includes(s) ? open.filter((x) => x !== s) : [...open, s]));
  const [dueOpen, setDueOpen] = useState(false);
  const feeInvoice = useMakeFeeInvoice(leadId);
  const [seatAction, setSeatAction] = useState<ApiSeatAction | null>(null);
  const [statusAction, setStatusAction] = useState<"cancel" | "reinstate" | null>(null);
  const statusMutation = useEnrollmentStatusAction(leadId);
  const [changeStatusOpen, setChangeStatusOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const isCancelled = enrollment.status === "cancelled";
  const isPending = enrollment.status === "pending";
  // While pending the agent is part of the enrollment; after confirm it needs its own right.
  const canChangeAgent = leadId != null && (isPending ? canManage : can("agents.change"));
  const [adjustOpen, setAdjustOpen] = useState(false);
  const agreed = Number(enrollment.agreed_amount);
  const paid = Number(enrollment.total_paid);
  const extras = Number(enrollment.extra_charges_total ?? 0);
  const discounts = Number(enrollment.discounts_total ?? 0);
  const writeOffs = Number(enrollment.write_offs_total ?? 0);
  const refunds = Number(enrollment.refunds_total ?? 0);
  // Paid on an earlier course (Change course), and the unpaid part dropped when this one changed course.
  const credits = Number(enrollment.credits_total ?? 0);
  const movedOut = Number(enrollment.moved_out_total ?? 0);
  const remaining = Number(enrollment.remaining_amount);
  // What the student must pay in the end, and what they have paid net of refunds (credits count as paid).
  const due = agreed + extras - discounts - writeOffs - movedOut;
  const netPaid = paid - refunds + credits;
  const pct = due > 0 ? Math.max(0, Math.min(100, Math.round((netPaid / due) * 100))) : 100;
  const enrolledBatch = enrolledBatchIfDifferent(enrollment);
  const dueRows = enrollment.due_dates ?? [];
  const { lateAmount, daysLate, next } = dueSummary(dueRows);
  const canInvoice =
    leadId != null && canSit(enrollment) && !noMoney && enrollment.has_fee_invoice === false;
  const sendReminder = useSendReminder(leadId);
  const [remindOpen, setRemindOpen] = useState(false);
  const canRemind = canManage && leadId != null && canSit(enrollment) && !noMoney && remaining > 0;
  const feeLink = noMoney ? "" : (enrollment.fee_link ?? "");
  function copyFeeLink() {
    void copyText(feeLink).then(
      () => toast.success("Fee link copied"),
      () => toast.error("Could not copy the link"),
    );
  }

  const summaries: Partial<Record<Section, string | null>> = {
    fee: `Total ${formatNPR(agreed)}`,
    due:
      lateAmount > 0
        ? `Late ${formatNPR(lateAmount)}`
        : next?.due_on
          ? `Next ${formatDate(next.due_on)}`
          : dueRows.length
            ? "All paid"
            : null,
    seats: seatText(enrollment),
  };

  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {page ? (
                <p className="font-headline text-lg font-semibold">
                  {enrollment.course_name ?? "Course"}
                </p>
              ) : (
                <Link
                  to={`/enrollments/${enrollment.id}`}
                  className="font-headline text-lg font-semibold hover:underline"
                >
                  {enrollment.course_name ?? "Course"}
                </Link>
              )}
              <StatusPill status={enrollment.status} />
              <JoinBadge joinType={enrollment.join_type} />
              {isRepeat && <RepeatBadge />}
              {enrollment.is_full_paid && !noMoney && <Badge variant="brand">Fully paid</Badge>}
            </div>
            <p className="text-muted-foreground mt-0.5 text-sm">
              {seatText(enrollment)} · Enrolled{" "}
              {formatDate(enrollment.enrollment_date ?? undefined)}
              {enrollment.sold_by_name ? ` · Counselor ${enrollment.sold_by_name}` : ""}
            </p>
            <EnrollmentNotes enrollment={enrollment} credits={credits} />
          </div>
          {(canManage || canPay || canAdjust || canChangeAgent) && (
            <div className="flex items-center gap-2">
              {canChange && (
                <Button size="sm" variant="outline" onClick={() => setChangeOpen(true)}>
                  <Shuffle /> Change
                </Button>
              )}
              {canManage && isPending && leadId != null && (
                <Button size="sm" variant="brand" onClick={() => setConfirmOpen(true)}>
                  <BadgeCheck /> Confirm
                </Button>
              )}
              {canPay && !isCancelled && (
                <Button size="sm" variant="outline" onClick={() => setPayOpen(true)}>
                  <Receipt /> Record payment
                </Button>
              )}
              {(canManage || canAdjust || canChangeAgent || (canPay && isCancelled)) && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="outline" className="size-8" aria-label="More actions">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    {canManage && leadId != null && canSit(enrollment) && (
                      <>
                        <SeatMenuItems enrollment={enrollment} onAction={setSeatAction} />
                        {canRepeat && (
                          <DropdownMenuItem onSelect={() => setRepeatOpen(true)}>
                            <Repeat className="size-4" /> Repeat in another batch
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                      </>
                    )}
                    {canPay && isCancelled && (
                      <DropdownMenuItem onSelect={() => setPayOpen(true)}>
                        <Receipt /> Record payment
                      </DropdownMenuItem>
                    )}
                    {canAdjust && (
                      <DropdownMenuItem onSelect={() => setAdjustOpen(true)}>
                        <Coins /> Money entry
                      </DropdownMenuItem>
                    )}
                    {canManage && canInvoice && (
                      <DropdownMenuItem
                        disabled={feeInvoice.isPending}
                        onSelect={() => feeInvoice.mutate(enrollment.id)}
                      >
                        <FileText /> Create fee invoice
                      </DropdownMenuItem>
                    )}
                    {canManage && feeLink && (
                      <DropdownMenuItem onSelect={copyFeeLink}>
                        <Link2 /> Copy fee link
                      </DropdownMenuItem>
                    )}
                    {canRemind && (
                      <DropdownMenuItem onSelect={() => setRemindOpen(true)}>
                        <Send /> Send payment reminder
                      </DropdownMenuItem>
                    )}
                    {canChangeAgent && (
                      <DropdownMenuItem onSelect={() => setAgentOpen(true)}>
                        <UserCog /> Change counselor
                      </DropdownMenuItem>
                    )}
                    {canManage && (
                      <>
                        <DropdownMenuItem onSelect={onEdit}>
                          <PencilLine /> Edit
                        </DropdownMenuItem>
                        {leadId != null && !isCancelled && !isPending && (
                          <DropdownMenuItem onSelect={() => setChangeStatusOpen(true)}>
                            <RefreshCw /> Change status
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        {isCancelled ? (
                          <DropdownMenuItem onSelect={() => setStatusAction("reinstate")}>
                            <RotateCcw /> Reinstate
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => setStatusAction("cancel")}
                          >
                            <Ban /> Cancel enrollment
                          </DropdownMenuItem>
                        )}
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </div>

        {!noMoney && (
          <>
            <div className="mt-4 grid grid-cols-3 divide-x rounded-xl border">
              <Stat label="Total fee" value={formatNPR(due)} />
              <Stat label="Paid" value={formatNPR(netPaid)} />
              <Stat
                label={remaining < 0 ? "Credit" : "Remaining"}
                value={formatNPR(Math.abs(remaining))}
                tone={lateAmount > 0 ? "text-destructive" : undefined}
              />
            </div>

            <div className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full">
              <div
                className={cn("h-full rounded-full", remaining <= 0 ? "bg-emerald-500" : "bg-brand")}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="text-muted-foreground mt-1.5 text-xs">
              {pct}% collected
              {lateAmount > 0 ? (
                <span className="text-destructive">
                  {" "}
                  · Late {formatNPR(lateAmount)} · {daysText(daysLate)}
                </span>
              ) : next?.due_on ? (
                ` · Next due ${formatDate(next.due_on)}: ${formatNPR(Number(next.left))}`
              ) : (
                ""
              )}
            </p>
          </>
        )}

        {leadId != null && <TeamsLicenceLine enrollment={enrollment} canManage={canManage} />}
        <CertificateLine enrollment={enrollment} />
      </div>

      {sections.map((s) => (
        <SectionRow
          key={s}
          title={SECTION_LABEL[s]}
          summary={summaries[s]}
          summaryTone={s === "due" && lateAmount > 0 ? "text-destructive" : undefined}
          open={isOpen(s)}
          onToggle={() => toggle(s)}
        >
          {s === "fee" && (
            <>
              <div className="grid gap-x-8 sm:grid-cols-2">
                <div>
                  <Fee label="Listed fee" value={formatNPR(Number(enrollment.listed_fee))} />
                  <Fee
                    label="Discount"
                    value={formatNPR(Math.round((Number(enrollment.listed_fee) - agreed) * 100) / 100)}
                  />
                  <Fee label="Total" value={formatNPR(agreed)} strong />
                </div>
                <div>
                  {extras > 0 && <Fee label="Extra charges" value={`+ ${formatNPR(extras)}`} />}
                  {discounts > 0 && (
                    <Fee label="Later discounts" value={`− ${formatNPR(discounts)}`} />
                  )}
                  {writeOffs > 0 && <Fee label="Written off" value={`− ${formatNPR(writeOffs)}`} />}
                  {movedOut > 0 && (
                    <Fee label="Moved to another course" value={`− ${formatNPR(movedOut)}`} />
                  )}
                  <Fee label="Paid" value={formatNPR(paid)} />
                  {credits > 0 && (
                    <Fee
                      label={`Paid on ${enrollment.changed_from_course_name ?? "earlier course"}`}
                      value={`+ ${formatNPR(credits)}`}
                    />
                  )}
                  {refunds > 0 && <Fee label="Refunded" value={`+ ${formatNPR(refunds)}`} />}
                  <Fee
                    label={remaining < 0 ? "Credit" : "Remaining"}
                    value={formatNPR(Math.abs(remaining))}
                    strong
                  />
                  {enrolledBatch && <Fee label="Enrolled batch" value={enrolledBatch} />}
                  {enrollment.student_name && <Fee label="Student" value={enrollment.student_name} />}
                  <Fee label="Counselor" value={enrollment.sold_by_name ?? "—"} />
                  {enrollment.confirmed_at && (
                    <Fee label="Sold on" value={formatDate(enrollment.confirmed_at)} />
                  )}
                  {enrollment.created_by_name && (
                    <Fee label="Created by" value={enrollment.created_by_name} />
                  )}
                </div>
              </div>
              {enrollment.remarks && (
                <p className="text-muted-foreground mt-3 text-sm">{enrollment.remarks}</p>
              )}
            </>
          )}
          {s === "payments" && (
            <EnrollmentPayments leadId={leadId} enrollment={enrollment} />
          )}
          {s === "due" && (
            <>
              <DueDatesList rows={dueRows} />
              {(feeLink || canRemind || (canManage && leadId != null)) && (
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  {feeLink && (
                    <Button size="sm" variant="outline" onClick={copyFeeLink}>
                      <Link2 /> Copy fee link
                    </Button>
                  )}
                  {canRemind && (
                    <Button size="sm" variant="outline" onClick={() => setRemindOpen(true)}>
                      <Send /> Send reminder
                    </Button>
                  )}
                  {canManage && leadId != null && (
                    <Button size="sm" variant="outline" onClick={() => setDueOpen(true)}>
                      <CalendarClock /> Change due dates
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
          {s === "reminders" && <ReminderList leadId={leadId} enrollmentId={enrollment.id} />}
          {s === "seats" && <SeatHistoryList enrollment={enrollment} />}
          {s === "history" && <EnrollmentHistoryList leadId={leadId} enrollment={enrollment} />}
        </SectionRow>
      ))}

      <SeatDialog
        leadId={leadId}
        enrollment={enrollment}
        action={seatAction}
        onClose={() => setSeatAction(null)}
      />

      {canChange && (
        <ChangeDialog
          leadId={leadId}
          enrollment={enrollment}
          open={changeOpen}
          onClose={() => setChangeOpen(false)}
        />
      )}
      {canRepeat && (
        <RepeatDialog
          leadId={leadId}
          enrollment={enrollment}
          open={repeatOpen}
          onClose={() => setRepeatOpen(false)}
        />
      )}

      <PaymentDialog
        open={payOpen}
        onClose={() => setPayOpen(false)}
        leadId={leadId}
        enrollmentApiId={enrollment.id}
      />

      <ChangeDueDatesDialog
        leadId={leadId}
        enrollment={enrollment}
        open={dueOpen}
        onClose={() => setDueOpen(false)}
      />

      <AlertDialog open={remindOpen} onOpenChange={(o) => !o && setRemindOpen(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send payment reminder?</AlertDialogTitle>
            <AlertDialogDescription>
              {enrollment.student_name || enrollment.lead_name} · {formatNPR(remaining)} due
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <Button
              variant="brand"
              loading={sendReminder.isPending}
              onClick={() =>
                sendReminder.mutate(enrollment.id, { onSuccess: () => setRemindOpen(false) })
              }
            >
              <Send /> Send
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AdjustmentDialog
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        leadId={leadId}
        enrollment={enrollment}
      />

      <EnrollDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        leadId={leadId}
        enrollment={enrollment}
      />

      <ReasonDialog
        open={statusAction === "reinstate"}
        onClose={() => setStatusAction(null)}
        title="Reinstate enrollment"
        confirmLabel="Reinstate"
        pending={statusMutation.isPending}
        onConfirm={(reason) =>
          statusMutation.mutate(
            { id: enrollment.id, action: "reinstate", reason },
            { onSuccess: () => setStatusAction(null) },
          )
        }
      />

      <CancelEnrollmentDialog
        leadId={leadId}
        enrollment={enrollment}
        open={statusAction === "cancel"}
        onClose={() => setStatusAction(null)}
      />

      {leadId != null && canChangeAgent && (
        <ChangeAgentDialog
          leadId={leadId}
          enrollment={enrollment}
          open={agentOpen}
          onClose={() => setAgentOpen(false)}
        />
      )}

      {leadId != null && (
        <ChangeStatusDialog
          leadId={leadId}
          enrollment={enrollment}
          open={changeStatusOpen}
          onClose={() => setChangeStatusOpen(false)}
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------------- the panel */

const GROUPS: { title: string; statuses: ApiEnrollmentStatus[] }[] = [
  { title: "Pending", statuses: ["pending"] },
  { title: "Confirmed", statuses: ["confirmed", "active", "completed"] },
  { title: "Closed", statuses: ["cancelled", "dropped_out", "transferred"] },
];

/** The money line in the list: what is agreed, what is left, or why it closed. */
function listMoney(e: ApiEnrollment) {
  const netPaid = Number(e.total_paid) - Number(e.refunds_total ?? 0);
  const remaining = Number(e.remaining_amount);
  if (e.status === "pending") {
    const agreed = formatNPR(Number(e.agreed_amount));
    return netPaid > 0 ? `${agreed} · ${formatNPR(netPaid)} paid` : agreed;
  }
  if (e.changed_to) return `Changed to ${e.changed_to.course_name}`;
  if (!canSit(e)) return label(e.status);
  if (e.ledger_repeat) return "Enrolled before the CRM";
  if (e.is_repeat) return `Fee on ${e.repeat_of_batch_name ?? "first enrollment"}`;
  if (e.join_type === "otj") return "Paid by partner";
  if (remaining > 0) return `${formatNPR(remaining)} left`;
  if (remaining < 0) return `${formatNPR(-remaining)} credit`;
  return "Fully paid";
}

function listBatch(e: ApiEnrollment) {
  if (canSit(e) && e.seat_state === "paused") return "Paused";
  return (canSit(e) ? e.current_batch_name : e.batch_name) || "No batch";
}

function EnrollmentListItem({
  enrollment: e,
  selected,
  onSelect,
}: {
  enrollment: ApiEnrollment;
  selected: boolean;
  onSelect: () => void;
}) {
  const late = canSit(e) && dueSummary(e.due_dates ?? []).lateAmount > 0;
  const extraStatus = e.status === "active" || e.status === "completed";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected || undefined}
      className={cn(
        "w-full rounded-xl border px-3 py-2.5 text-left transition-colors",
        selected
          ? "border-brand/40 bg-brand/5 ring-brand/20 ring-1"
          : "hover:bg-muted/50 border-transparent",
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <p className="truncate text-sm font-medium">{e.course_name ?? "Course"}</p>
        <JoinBadge joinType={e.join_type} />
        {e.is_repeat && <RepeatBadge />}
      </div>
      <p className="text-muted-foreground truncate text-xs">
        {listBatch(e)} · {formatDate(e.enrollment_date ?? undefined)}
        {extraStatus ? ` · ${label(e.status)}` : ""}
      </p>
      <p
        className={cn(
          "mt-1 text-xs font-medium",
          late ? "text-destructive" : "text-foreground/80",
          !canSit(e) && e.status !== "pending" && "text-muted-foreground capitalize",
        )}
      >
        {listMoney(e)}
      </p>
    </button>
  );
}

/**
 * Enrollment tab (live path): the lead's enrollments on the left, grouped by
 * status, and the one picked on the right. The pick is kept in the URL.
 */
export function EnrollmentsPanel({
  leadId,
  primaryCourseId,
  canManage,
}: {
  leadId?: number;
  primaryCourseId?: number | null;
  canManage: boolean;
}) {
  const { enrollments, isLoading } = useLeadEnrollments(leadId);
  const canCreate = useRole().can("enrollment.create");
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ApiEnrollment | null>(null);
  // The ids before "New enrollment", so the new one can be picked once it shows up.
  const [idsBefore, setIdsBefore] = useState<number[] | null>(null);

  const pickedId = Number(searchParams.get("enrollment"));
  const selected =
    enrollments.find((e) => e.id === pickedId) ??
    enrollments.find((e) => e.status === "pending") ??
    enrollments.find((e) => canSit(e)) ??
    enrollments[0];

  const select = (id: number) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "enrollment");
        next.set("enrollment", String(id));
        return next;
      },
      { replace: true },
    );

  useEffect(() => {
    if (!idsBefore) return;
    const added = enrollments.find((e) => !idsBefore.includes(e.id));
    if (!added) return;
    setIdsBefore(null);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", "enrollment");
        next.set("enrollment", String(added.id));
        return next;
      },
      { replace: true },
    );
  }, [enrollments, idsBefore, setSearchParams]);

  const startCreate = () => {
    setIdsBefore(enrollments.map((e) => e.id));
    setCreateOpen(true);
  };

  if (isLoading) {
    return (
      <div className="@container">
        <div className="grid gap-4 @3xl:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="space-y-2">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="@container">
      {enrollments.length > 0 && selected ? (
        <div className="grid items-start gap-4 @3xl:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">
                Enrollments{" "}
                <span className="text-muted-foreground font-normal">{enrollments.length}</span>
              </p>
              {canCreate && (
                <Button size="sm" variant="outline" onClick={startCreate}>
                  <Plus /> New enrollment
                </Button>
              )}
            </div>
            {GROUPS.map((g) => {
              const rows = enrollments.filter((e) => g.statuses.includes(e.status));
              if (!rows.length) return null;
              return (
                <div key={g.title} className="space-y-1">
                  <p className="text-muted-foreground px-1 text-xs font-medium">
                    {g.title} · {rows.length}
                  </p>
                  {rows.map((e) => (
                    <EnrollmentListItem
                      key={e.id}
                      enrollment={e}
                      selected={e.id === selected.id}
                      onSelect={() => select(e.id)}
                    />
                  ))}
                </div>
              );
            })}
          </div>
          <EnrollmentCard
            key={selected.id}
            leadId={leadId}
            enrollment={selected}
            canManage={canManage}
            onEdit={() => setEditing(selected)}
          />
        </div>
      ) : (
        <div className="py-8 text-center">
          <p className="text-muted-foreground text-sm">This lead is not enrolled yet.</p>
          {canCreate && (
            <Button size="sm" variant="outline" className="mt-3" onClick={startCreate}>
              <Plus /> Create enrollment
            </Button>
          )}
        </div>
      )}

      <EnrollDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        leadId={leadId}
        primaryCourseId={primaryCourseId}
        converted={enrollments.some((e) => e.student != null)}
      />
      <EnrollmentDialog
        open={editing != null}
        onClose={() => setEditing(null)}
        leadId={leadId}
        enrollment={editing}
      />
    </div>
  );
}

/** Payments tab (live path) — every payment of the lead across its enrollments. */
export function LeadPaymentsPanel({ leadId }: { leadId?: number }) {
  const { can } = useRole();
  const { rows, isLoading } = useLeadPayments(leadId);
  const { enrollments } = useLeadEnrollments(leadId);
  const [payOpen, setPayOpen] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [targetEnrollment, setTargetEnrollment] = useState<ApiEnrollment | null>(null);

  if (isLoading) return <Skeleton className="h-32 w-full rounded-xl" />;
  if (!rows.length)
    return <p className="text-muted-foreground py-8 text-center text-sm">No payments recorded.</p>;

  const collected = rows
    .filter((r) => r.payment.status === "successful")
    .reduce((s, r) => s + Number(r.payment.amount), 0);

  function startRecord() {
    if (!leadId) return;
    if (enrollments.length === 0) {
      toast.error("Create an enrollment first — payments are recorded against one.");
      return;
    }
    if (enrollments.length === 1) {
      setTargetEnrollment(enrollments[0]);
      setPayOpen(true);
      return;
    }
    setPickOpen(true);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted-foreground text-sm">
          {rows.length} payment{rows.length > 1 ? "s" : ""} across {new Set(rows.map((r) => r.enrollment?.id)).size}{" "}
          enrollment{new Set(rows.map((r) => r.enrollment?.id)).size > 1 ? "s" : ""}
        </p>
        <div className="flex items-center gap-3">
          <p className="text-sm font-semibold">{formatNPR(collected)} collected</p>
          {can("payment.record") && (
            <Button size="sm" variant="outline" onClick={startRecord}>
              <Receipt /> Record payment
            </Button>
          )}
        </div>
      </div>
      <ul className="divide-border divide-y">
        {rows.map(({ payment: p, enrollment: e }) => (
          <li key={p.id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0">
              <p className={cn("text-sm font-medium", p.status === "voided" && "line-through")}>
                {formatNPR(Number(p.amount))}
                {e?.course_name && (
                  <span className="text-muted-foreground font-normal"> · {e.course_name}</span>
                )}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {formatDateTime(p.payment_date)} · {p.account_name || label(p.payment_method ?? "")} ·{" "}
                {p.transaction_reference || "no ref"}
                {p.received_by_name ? ` · by ${p.received_by_name}` : ""}
              </p>
              {p.notes && <p className="text-muted-foreground mt-0.5 text-xs italic">{p.notes}</p>}
              <VoidNote payment={p} />
              <RejectedCorrectionNote change={p.my_rejected_change} />
            </div>
            <div className="flex flex-wrap shrink-0 items-center justify-end gap-1.5">
              {p.pending_change != null && <CorrectionWaitingBadge />}
              <CorrectedBadge correction={p.latest_correction} />
              <PaymentPill status={p.status} />
              {can("payment.manage") && e && leadId != null && (
                <PaymentActions
                  leadId={leadId}
                  enrollmentId={e.id}
                  paymentId={p.id}
                  status={p.status}
                  amount={Number(p.amount)}
                  paymentDate={p.payment_date}
                  reference={p.transaction_reference}
                  notes={p.notes}
                  receiptNumber={p.receipt_number}
                  accountId={p.account}
                  accountName={p.account_name}
                  pendingChange={p.pending_change}
                  pendingChangeBy={p.pending_change_by}
                  remainingAmount={Number(e.remaining_amount)}
                  pendingTotal={Number(e.pending_total ?? 0)}
                />
              )}
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={pickOpen} onOpenChange={(o) => !o && setPickOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Choose enrollment</DialogTitle>
            <DialogDescription>Payments are recorded against a specific enrollment.</DialogDescription>
          </DialogHeader>
          <Select
            value={targetEnrollment != null ? String(targetEnrollment.id) : undefined}
            onValueChange={(v) =>
              setTargetEnrollment(enrollments.find((e) => e.id === Number(v)) ?? null)
            }
          >
            <SelectTrigger>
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
          <DialogFooter>
            <Button variant="outline" onClick={() => setPickOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="brand"
              disabled={targetEnrollment == null}
              onClick={() => {
                setPickOpen(false);
                setPayOpen(true);
              }}
            >
              Continue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {targetEnrollment && (
        <PaymentDialog
          key={targetEnrollment.id}
          open={payOpen}
          onClose={() => {
            setPayOpen(false);
            setTargetEnrollment(null);
          }}
          leadId={leadId}
          enrollmentApiId={targetEnrollment.id}
        />
      )}
    </div>
  );
}
