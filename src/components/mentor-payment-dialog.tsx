import { PencilLine, Undo2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useMentors } from "@/hooks/use-b2b-work";
import { useMentorPaymentSummary, useMentorPayments, useSaveMentorPayment } from "@/hooks/use-mentor-payments";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatNPR } from "@/lib/leads-format";
import { localToday } from "@/lib/seats";
import type { ApiMentor } from "@/types/b2b";
import type { MentorPayment, MentorPaymentBody } from "@/types/mentor-payments";

const MAX_PART = 12;
/** Each part is due 20 days after the one before, counted from the batch start. */
const DAYS_PER_PART = 20;

/** 1 → "1st", 2 → "2nd", 11 → "11th". */
function ordinal(n: number) {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** The batch start + 20 days × part, as YYYY-MM-DD; "" without a start or a part. */
function dueFor(start: string | null | undefined, part: number | null) {
  if (!start || part == null) return "";
  const d = new Date(`${start}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  d.setDate(d.getDate() + DAYS_PER_PART * part);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "1386.00" → "1386"; null → "". */
function plain(value: string | null | undefined) {
  if (value == null || value === "") return "";
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : value;
}

function times(sessions: string, rate: string): number | null {
  if (sessions.trim() === "" || rate.trim() === "") return null;
  const s = Number(sessions);
  const r = Number(rate);
  if (!Number.isFinite(s) || !Number.isFinite(r)) return null;
  return Math.round(s * r * 100) / 100;
}

function mentorLabel(m: ApiMentor) {
  const internal = m.in_house;
  const rate = m.rate_per_session != null ? `${formatNPR(Number(m.rate_per_session))}/session` : internal ? "average rate" : "no rate";
  return [m.name, internal ? "Internal" : "External", rate].join(" · ");
}

export interface MentorPaymentBatch {
  id: number;
  name: string;
  start_date: string | null;
}

/**
 * Add or edit a mentor payment of a course batch. External mentors are paid
 * per session (To pay, then Paid); internal mentors' sessions are only counted.
 */
export function MentorPaymentDialog({
  open,
  onClose,
  batch,
  payment,
}: {
  open: boolean;
  onClose: () => void;
  batch: MentorPaymentBatch;
  /** Edit this one; left out to add. */
  payment?: MentorPayment | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {open && <PaymentForm key={payment?.id ?? "new"} batch={batch} payment={payment ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({
  batch,
  payment,
  onClose,
}: {
  batch: MentorPaymentBatch;
  payment: MentorPayment | null;
  onClose: () => void;
}) {
  const editing = payment != null;
  const save = useSaveMentorPayment();
  const mentorsQ = useMentors({ is_active: true }, !editing);
  const summaryQ = useMentorPaymentSummary({});
  const mentors = useMemo(() => mentorsQ.data?.results ?? [], [mentorsQ.data]);

  const startSessions = plain(payment?.sessions);
  const startRate = plain(payment?.rate);
  const startTyped = editing && times(startSessions, startRate) !== Number(payment.amount);

  const [mentorId, setMentorId] = useState(payment ? String(payment.mentor) : "");
  const [part, setPart] = useState<string>(payment ? (payment.part != null ? String(payment.part) : "none") : "");
  const [sessions, setSessions] = useState(startSessions);
  const [rate, setRate] = useState(startRate);
  const [amountTyped, setAmountTyped] = useState(startTyped);
  const [amount, setAmount] = useState(payment ? plain(payment.amount) : "");
  const [dueOn, setDueOn] = useState(payment?.due_on ?? "");
  const [dueTouched, setDueTouched] = useState(editing);
  const [paid, setPaid] = useState(payment?.status === "paid");
  const [paidOn, setPaidOn] = useState(payment?.paid_on ?? localToday());
  const [note, setNote] = useState(payment?.note ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState<string | null>(null);

  const mentor = mentors.find((m) => String(m.id) === mentorId);
  const internal = payment ? payment.internal : !!mentor?.in_house;
  const averageRate = summaryQ.data?.average_rate ?? null;

  // The parts this mentor already has on this batch (add only), to offer the next one.
  const takenQ = useMentorPayments(
    { course_batch: batch.id, mentor: Number(mentorId), page_size: 100 },
    !editing && !!mentorId,
  );
  // While another mentor's list is still shown (placeholder data), nothing counts as taken yet.
  const takenData = takenQ.isPlaceholderData ? undefined : takenQ.data;
  const taken = useMemo(
    () => new Set((takenData?.results ?? []).map((p) => p.part).filter((p): p is number => p != null)),
    [takenData],
  );

  // A new mentor: their rate, and the next part they don't have yet.
  useEffect(() => {
    if (editing || !mentor) return;
    setRate(plain(mentor.rate_per_session) || (mentor.in_house ? plain(averageRate) : ""));
    setPaid(false);
    // averageRate can arrive later; only fill it while the rate is still blank.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentorId]);

  useEffect(() => {
    if (editing || !mentor || !mentor.in_house || mentor.rate_per_session != null || rate) return;
    if (averageRate) setRate(plain(averageRate));
  }, [averageRate, editing, mentor, rate]);

  useEffect(() => {
    if (editing || !mentorId || !takenData) return;
    let next: number | null = null;
    for (let n = 1; n <= MAX_PART; n += 1) {
      if (!taken.has(n)) {
        next = n;
        break;
      }
    }
    setPart(next != null ? String(next) : "none");
  }, [editing, mentorId, takenData, taken]);

  // The due date follows the part until it is typed.
  const partNumber = part && part !== "none" ? Number(part) : null;
  useEffect(() => {
    if (dueTouched) return;
    setDueOn(dueFor(batch.start_date, partNumber));
  }, [batch.start_date, partNumber, dueTouched]);

  const computed = times(sessions, rate);
  const shownAmount = amountTyped ? Number(amount || 0) : computed;

  function clear(...keys: string[]) {
    setErrors((e) => {
      const next = { ...e };
      for (const k of keys) delete next[k];
      return next;
    });
    setTopError(null);
  }

  function check(): Record<string, string> {
    const e: Record<string, string> = {};
    if (!mentorId) e.mentor = "Pick a mentor.";
    const neg = (v: string) => v.trim() !== "" && (!Number.isFinite(Number(v)) || Number(v) < 0);
    if (neg(sessions)) e.sessions = "Sessions can't be below 0.";
    if (neg(rate)) e.rate = "The rate can't be below 0.";
    if (amountTyped) {
      if (amount.trim() === "") e.amount = "Enter the amount.";
      else if (neg(amount)) e.amount = "The amount can't be below 0.";
    } else if (computed == null) {
      e.amount = "Give the amount, or the sessions and the rate per session.";
    }
    if (paid && !internal && !paidOn) e.paid_on = "Pick the day it was paid.";
    return e;
  }

  function addBody(): MentorPaymentBody {
    return {
      course_batch: batch.id,
      mentor: Number(mentorId),
      part: partNumber,
      ...(sessions.trim() !== "" ? { sessions: sessions.trim() } : {}),
      ...(rate.trim() !== "" ? { rate: rate.trim() } : {}),
      ...(amountTyped ? { amount: amount.trim() } : {}),
      ...(dueOn ? { due_on: dueOn } : {}),
      // Internal: the server counts it.
      ...(!internal ? { status: paid ? ("paid" as const) : ("to_pay" as const) } : {}),
      ...(!internal && paid ? { paid_on: paidOn } : {}),
      ...(note.trim() ? { note: note.trim() } : {}),
    };
  }

  /** Only what changed. A typed amount is sent again when sessions or rate change, so it stays. */
  function editBody(p: MentorPayment): MentorPaymentBody {
    const body: MentorPaymentBody = {};
    const origPart = p.part != null ? String(p.part) : "none";
    if (part !== origPart) body.part = partNumber;
    const sessionsChanged = sessions.trim() !== startSessions;
    const rateChanged = rate.trim() !== startRate;
    if (sessionsChanged) body.sessions = sessions.trim() === "" ? null : sessions.trim();
    if (rateChanged) body.rate = rate.trim() === "" ? null : rate.trim();
    if (amountTyped) {
      if (sessionsChanged || rateChanged || Number(amount) !== Number(p.amount) || !startTyped) body.amount = amount.trim();
    } else if (startTyped) {
      // Back to sessions × rate.
      body.amount = null;
    }
    if ((dueOn || null) !== (p.due_on || null)) body.due_on = dueOn || null;
    if (!p.internal) {
      const wasPaid = p.status === "paid";
      if (paid !== wasPaid) {
        body.status = paid ? "paid" : "to_pay";
        if (paid) body.paid_on = paidOn;
      } else if (paid && paidOn !== p.paid_on) {
        body.paid_on = paidOn;
      }
    }
    if (note.trim() !== (p.note ?? "")) body.note = note.trim();
    return body;
  }

  function submit() {
    const e = check();
    setErrors(e);
    setTopError(null);
    if (Object.keys(e).length) return;
    const body = payment ? editBody(payment) : addBody();
    if (payment && Object.keys(body).length === 0) {
      onClose();
      return;
    }
    save.mutate(
      { id: payment?.id, body },
      {
        onSuccess: onClose,
        onError: (err) => {
          const fields = fieldErrorsOf(err);
          const { non_field_errors: nonField, ...rest } = fields;
          setErrors(rest);
          if (nonField) setTopError(nonField);
          else if (!Object.keys(rest).length) setTopError(apiErrorMessage(err, "Could not save the payment"));
        },
      },
    );
  }

  const mentorOptions = mentors.map((m) => ({ value: String(m.id), label: mentorLabel(m) }));
  const partOptions = Array.from({ length: MAX_PART }, (_, i) => i + 1);

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit mentor payment" : "Add mentor payment"}</DialogTitle>
        <DialogDescription>
          {batch.name}
          {internal && (mentorId || editing)
            ? " · An internal mentor's sessions are only counted, as a cost of the batch."
            : ""}
        </DialogDescription>
      </DialogHeader>
      <form
        id="mentor-payment-form"
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid min-w-0 gap-2 sm:col-span-2">
          <Label required>Mentor</Label>
          {editing ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">{payment.mentor_name}</span>
              <Badge variant={payment.internal ? "secondary" : "outline"}>{payment.internal ? "Internal" : "External"}</Badge>
            </div>
          ) : (
            <Combobox
              value={mentorId}
              onChange={(v) => {
                setMentorId(v);
                clear("mentor", "part", "status", "rate", "amount");
              }}
              options={mentorOptions}
              placeholder={mentorsQ.isLoading ? "Loading mentors…" : "Pick a mentor"}
              searchPlaceholder="Search mentors…"
              emptyText="No active mentor found."
              loading={mentorsQ.isFetching}
            />
          )}
          {errors.mentor && <p className="text-destructive text-xs">{errors.mentor}</p>}
        </div>

        <div className="grid gap-2">
          <Label>Part</Label>
          <Select
            value={part || undefined}
            onValueChange={(v) => {
              setPart(v);
              clear("part", "due_on");
            }}
            disabled={!editing && !mentorId}
          >
            <SelectTrigger aria-invalid={!!errors.part}>
              <SelectValue placeholder="Pick a part" />
            </SelectTrigger>
            <SelectContent>
              {partOptions.map((n) => {
                const isTaken = !editing && taken.has(n);
                return (
                  <SelectItem key={n} value={String(n)} disabled={isTaken}>
                    {ordinal(n)} payment{isTaken ? " (added)" : ""}
                  </SelectItem>
                );
              })}
              <SelectItem value="none">One-off</SelectItem>
            </SelectContent>
          </Select>
          {errors.part && <p className="text-destructive text-xs">{errors.part}</p>}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="mp-due">{internal ? "Month of these sessions" : "Due on"}</Label>
          <Input
            id="mp-due"
            type="date"
            value={dueOn}
            aria-invalid={!!errors.due_on}
            onChange={(e) => {
              setDueOn(e.target.value);
              setDueTouched(true);
              clear("due_on");
            }}
          />
          {errors.due_on ? (
            <p className="text-destructive text-xs">{errors.due_on}</p>
          ) : (
            !internal &&
            partNumber != null &&
            batch.start_date && (
              <p className="text-muted-foreground text-xs">
                Batch start + {DAYS_PER_PART * partNumber} days
              </p>
            )
          )}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="mp-sessions">Sessions</Label>
          <Input
            id="mp-sessions"
            type="number"
            inputMode="decimal"
            min={0}
            step={0.5}
            value={sessions}
            aria-invalid={!!errors.sessions}
            onChange={(e) => {
              setSessions(e.target.value);
              clear("sessions", "amount");
            }}
          />
          {errors.sessions && <p className="text-destructive text-xs">{errors.sessions}</p>}
        </div>

        <div className="grid gap-2">
          <Label htmlFor="mp-rate">Rate per session (Rs)</Label>
          <Input
            id="mp-rate"
            type="number"
            inputMode="decimal"
            min={0}
            value={rate}
            aria-invalid={!!errors.rate}
            onChange={(e) => {
              setRate(e.target.value);
              clear("rate", "amount");
            }}
          />
          {errors.rate ? (
            <p className="text-destructive text-xs">{errors.rate}</p>
          ) : (
            !editing &&
            mentor?.in_house &&
            mentor.rate_per_session == null && (
              <p className="text-muted-foreground text-xs">
                {averageRate
                  ? `The external mentors' average: ${formatNPR(Number(averageRate))}`
                  : "No external mentor has a rate yet."}
              </p>
            )
          )}
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="mp-amount">{internal ? "Amount (counted)" : "Amount"}</Label>
          {amountTyped ? (
            <div className="flex items-center gap-2">
              <Input
                id="mp-amount"
                type="number"
                inputMode="decimal"
                min={0}
                value={amount}
                aria-invalid={!!errors.amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  clear("amount");
                }}
                autoFocus
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  setAmountTyped(false);
                  clear("amount");
                }}
              >
                <Undo2 /> Sessions × rate
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <p className="text-lg font-semibold tabular-nums">
                {computed != null ? formatNPR(computed) : "—"}
              </p>
              <span className="text-muted-foreground text-xs">
                {computed != null ? `= ${sessions} × ${formatNPR(Number(rate))}` : "Sessions × rate"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto size-8"
                aria-label="Type another amount"
                title="Type another amount"
                onClick={() => {
                  setAmountTyped(true);
                  setAmount(computed != null ? String(computed) : "");
                }}
              >
                <PencilLine />
              </Button>
            </div>
          )}
          {errors.amount && <p className="text-destructive text-xs">{errors.amount}</p>}
        </div>

        {!internal && (
          <div className="grid gap-2 sm:col-span-2">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <Switch
                  checked={paid}
                  onCheckedChange={(v) => {
                    setPaid(v);
                    clear("status", "paid_on");
                  }}
                />
                {editing ? "Paid" : "Paid already"}
              </label>
              {paid && (
                <Input
                  type="date"
                  aria-label="Paid on"
                  className="w-44"
                  value={paidOn}
                  aria-invalid={!!errors.paid_on}
                  onChange={(e) => {
                    setPaidOn(e.target.value);
                    clear("paid_on");
                  }}
                />
              )}
            </div>
            {(errors.status || errors.paid_on) && (
              <p className="text-destructive text-xs">{errors.status || errors.paid_on}</p>
            )}
          </div>
        )}
        {internal && errors.status && <p className="text-destructive text-xs sm:col-span-2">{errors.status}</p>}

        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="mp-note">Note</Label>
          <Input id="mp-note" value={note} onChange={(e) => setNote(e.target.value)} />
          {errors.note && <p className="text-destructive text-xs">{errors.note}</p>}
        </div>

        {(topError || errors.course_batch) && (
          <p role="alert" className="text-destructive text-sm sm:col-span-2">
            {topError || errors.course_batch}
          </p>
        )}
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="mentor-payment-form"
          variant="brand"
          loading={save.isPending}
          disabled={save.isPending || (!editing && !mentorId)}
        >
          {editing ? "Save" : "Add"}
          {shownAmount != null && shownAmount > 0 ? ` · ${formatNPR(shownAmount)}` : ""}
        </Button>
      </DialogFooter>
    </>
  );
}
