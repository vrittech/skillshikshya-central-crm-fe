import { Ban } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ReasonDialog } from "@/components/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useRole } from "@/context/role";
import { useOtjBatches, useOtjMembers, useOtjPayments, useRecordOtjPayment, useVoidOtjPayment } from "@/hooks/use-otj";
import { apiErrorMessage } from "@/lib/api";
import { lastAccount } from "@/lib/last-account";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { localToday } from "@/lib/seats";
import { cn } from "@/lib/utils";
import { AccountChips } from "@/pages/leads/components/payment-fields";
import type { OtjMember, OtjPayment, OtjPaymentListParams } from "@/types/otj";
import { npr, round2 } from "./format";
import { FieldError, ServerError } from "./parts";

const ALL = "all";

interface Line {
  on: boolean;
  amount: string;
}

/**
 * Record what a partner paid: one payment split into a line per student, or
 * everything still due in one OTJ batch (Pay all due).
 */
export function RecordOtjPaymentDialog({
  open,
  onClose,
  partner,
  batchId,
  memberIds,
}: {
  open: boolean;
  onClose: () => void;
  partner: { id: number; name: string };
  /** The OTJ batch, fixed (the batch page). Left out: picked here, optional. */
  batchId?: number;
  /** Start with only these students ticked (Pay on a row, or the ticked rows). */
  memberIds?: number[];
}) {
  const [pickedBatch, setPickedBatch] = useState<string>(ALL);
  const batch = batchId ?? (pickedBatch === ALL ? undefined : Number(pickedBatch));
  const batchesQ = useOtjBatches({ partner: partner.id }, open && batchId == null);
  const membersQ = useOtjMembers({ partner: partner.id, otj_batch: batch }, open);
  const owing = useMemo(
    () => (membersQ.data?.results ?? []).filter((m) => Number(m.due) > 0),
    [membersQ.data],
  );

  const [lines, setLines] = useState<Record<number, Line>>({});
  const [payAll, setPayAll] = useState(false);
  const [date, setDate] = useState(localToday());
  const [account, setAccount] = useState<number | null>(lastAccount);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const record = useRecordOtjPayment();

  useEffect(() => {
    if (!open) return;
    setPickedBatch(ALL);
    setPayAll(false);
    setDate(localToday());
    setReference("");
    setNote("");
    setServerError(null);
  }, [open]);

  // Each student who owes starts ticked with what they owe.
  const owingKey = owing.map((m) => `${m.id}:${m.due}`).join(",");
  const pickKey = memberIds?.join(",") ?? "";
  useEffect(() => {
    if (!open) return;
    const only = memberIds?.length ? new Set(memberIds) : null;
    setLines(
      Object.fromEntries(
        owing.map((m) => [m.id, { on: only == null || only.has(m.id), amount: String(Number(m.due)) }]),
      ),
    );
    // owingKey stands for owing, pickKey for memberIds.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, owingKey, pickKey]);

  const lineError = (m: OtjMember) => {
    const l = lines[m.id];
    if (!l?.on) return null;
    const n = Number(l.amount || 0);
    if (!(n > 0)) return "Above 0";
    if (n > Number(m.due)) return `At most ${npr(m.due)}`;
    return null;
  };
  const picked = owing.filter((m) => lines[m.id]?.on);
  const fullAll = payAll && batch != null;
  const total = fullAll
    ? round2(owing.reduce((t, m) => t + Number(m.due), 0))
    : round2(picked.reduce((t, m) => t + Number(lines[m.id]?.amount || 0), 0));
  const errors = picked.some((m) => lineError(m) != null);
  const valid = !!date && total > 0 && (fullAll || (picked.length > 0 && !errors));

  function setLine(id: number, patch: Partial<Line>) {
    setLines((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function submit() {
    if (!valid) return;
    setServerError(null);
    record.mutate(
      {
        partner: partner.id,
        ...(batch != null ? { otj_batch: batch } : {}),
        payment_date: date,
        account,
        reference: reference.trim(),
        note: note.trim(),
        ...(fullAll
          ? { pay_full_due: true }
          : { lines: picked.map((m) => ({ member: m.id, amount: String(Number(lines[m.id].amount)) })) }),
      },
      {
        onSuccess: onClose,
        onError: (err) => setServerError(apiErrorMessage(err, "Could not record the payment")),
      },
    );
  }

  const batches = batchesQ.data?.results ?? [];
  const allOn = owing.length > 0 && owing.every((m) => lines[m.id]?.on);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Record partner payment</DialogTitle>
          <DialogDescription>
            {partner.name} pays for its students. One payment can cover one student or many.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {batchId == null && (
            <div className="grid gap-2">
              <Label>OTJ batch</Label>
              <Select value={pickedBatch} onValueChange={(v) => {
                setPickedBatch(v);
                if (v === ALL) setPayAll(false);
              }}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All batches</SelectItem>
                  {batches.map((b) => (
                    <SelectItem key={b.id} value={String(b.id)}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {batch != null && owing.length > 0 && (
            <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
              <span className="text-sm">
                <span className="font-medium">Pay all due</span>
                <span className="text-muted-foreground"> · everything still due in this batch</span>
              </span>
              <Switch checked={payAll} onCheckedChange={setPayAll} />
            </label>
          )}

          {membersQ.isLoading ? (
            <Skeleton className="h-32 w-full rounded-xl" />
          ) : owing.length === 0 ? (
            <p className="text-muted-foreground rounded-xl border border-dashed py-8 text-center text-sm">
              Nothing is due{batch != null ? " in this batch" : ""}.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 sticky top-0">
                  <tr className="text-muted-foreground text-left text-xs">
                    <th className="w-10 px-3 py-2">
                      <Checkbox
                        aria-label="Tick everyone"
                        disabled={fullAll}
                        checked={allOn}
                        onCheckedChange={(c) =>
                          setLines((prev) =>
                            Object.fromEntries(Object.entries(prev).map(([k, l]) => [k, { ...l, on: c === true }])),
                          )
                        }
                      />
                    </th>
                    <th className="px-3 py-2 font-semibold">Student</th>
                    <th className="px-3 py-2 text-right font-semibold">Due</th>
                    <th className="w-40 px-3 py-2 text-right font-semibold">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {owing.map((m) => {
                    const l = lines[m.id];
                    const err = fullAll ? null : lineError(m);
                    return (
                      <tr key={m.id} className="border-t">
                        <td className="px-3 py-2 align-top">
                          <Checkbox
                            aria-label={`Pay for ${m.name}`}
                            disabled={fullAll}
                            checked={fullAll || !!l?.on}
                            onCheckedChange={(c) => setLine(m.id, { on: c === true })}
                          />
                        </td>
                        <td className="px-3 py-2 align-top">
                          <p className="font-medium">{m.name}</p>
                          {batch == null && <p className="text-muted-foreground text-xs">{m.otj_batch_name}</p>}
                        </td>
                        <td className="px-3 py-2 text-right align-top tabular-nums">{npr(m.due)}</td>
                        <td className="px-3 py-2 align-top">
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            className="h-8 text-right"
                            aria-label={`Amount for ${m.name}`}
                            disabled={fullAll || !l?.on}
                            value={fullAll ? String(Number(m.due)) : (l?.amount ?? "")}
                            onChange={(e) => setLine(m.id, { amount: e.target.value, on: true })}
                          />
                          <FieldError>{err}</FieldError>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="otj-pay-date" required>
                Payment date
              </Label>
              <Input id="otj-pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="otj-pay-ref">Reference</Label>
              <Input
                id="otj-pay-ref"
                placeholder="Cheque or transaction no."
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label>Account</Label>
            <AccountChips value={account} onChange={setAccount} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="otj-pay-note">Note</Label>
            <Input
              id="otj-pay-note"
              placeholder="First instalment"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          <div className="bg-muted/60 flex items-baseline justify-between gap-3 rounded-lg px-3 py-2.5">
            <span className="text-muted-foreground text-sm">
              Total{fullAll ? ` · ${owing.length} students` : picked.length ? ` · ${picked.length} students` : ""}
            </span>
            <span className="font-headline text-xl font-semibold tabular-nums">{formatNPR(total)}</span>
          </div>

          <ServerError>{serverError}</ServerError>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" loading={record.isPending} disabled={!valid || record.isPending} onClick={submit}>
            Record payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function linesText(p: OtjPayment) {
  return p.lines.map((l) => `${l.name} ${Number(l.amount).toLocaleString("en-IN")}`).join(" · ");
}

/** Partner payments, newest first. Voided ones are struck through with the reason. */
export function OtjPaymentsList({ params, showBatch = false }: { params: OtjPaymentListParams; showBatch?: boolean }) {
  const { can } = useRole();
  const paymentsQ = useOtjPayments(params);
  const payments = paymentsQ.data?.results ?? [];
  const [voiding, setVoiding] = useState<OtjPayment | null>(null);
  const voidPayment = useVoidOtjPayment();
  const canVoid = can("otj.payments.void");

  if (paymentsQ.isLoading) {
    return <Skeleton className="h-24 w-full rounded-xl" />;
  }
  if (payments.length === 0) {
    return (
      <p className="text-muted-foreground rounded-xl border border-dashed py-8 text-center text-sm">
        No payments from the partner yet.
      </p>
    );
  }

  return (
    <>
      <ul className="divide-y rounded-xl border">
        {payments.map((p) => {
          const voided = p.voided_at != null;
          return (
            <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className={cn("min-w-0 flex-1", voided && "text-muted-foreground")}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={cn("font-semibold tabular-nums", voided && "line-through")}>{npr(p.amount)}</span>
                  <span className="text-muted-foreground text-sm">{formatDate(p.payment_date)}</span>
                  {voided && <Badge variant="secondary">Voided</Badge>}
                  {showBatch && p.otj_batch_name && <Badge variant="outline">{p.otj_batch_name}</Badge>}
                </div>
                <p className={cn("mt-0.5 text-sm", voided && "line-through")}>{linesText(p)}</p>
                <p className="text-muted-foreground text-xs">
                  {[p.account_name, p.reference, p.note, p.received_by_name && `by ${p.received_by_name}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {voided && (
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    Voided {formatDate(p.voided_at ?? undefined)}
                    {p.voided_by_name ? ` by ${p.voided_by_name}` : ""}: “{p.void_reason}”
                  </p>
                )}
              </div>
              {canVoid && !voided && (
                <Button size="sm" variant="ghost" onClick={() => setVoiding(p)}>
                  <Ban /> Void
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <ReasonDialog
        open={voiding != null}
        onClose={() => setVoiding(null)}
        title="Void payment"
        description={voiding ? `${npr(voiding.amount)} on ${formatDate(voiding.payment_date)}. To fix it, void it and record a new one.` : undefined}
        confirmLabel="Void payment"
        destructive
        pending={voidPayment.isPending}
        onConfirm={(reason) =>
          voiding && voidPayment.mutate({ id: voiding.id, reason }, { onSuccess: () => setVoiding(null) })
        }
      />
    </>
  );
}
