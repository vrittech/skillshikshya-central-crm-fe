import { useState } from "react";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSaveTrainingPayment } from "@/hooks/use-b2b-work";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { money, todayIso } from "@/lib/b2b";
import type { ApiTraining, ApiTrainingPayment } from "@/types/b2b";

const amountText = (n: number) => (n > 0 ? String(Math.round(n * 100) / 100) : "");

/** Record money received for a training (with the TDS they held back), or edit a payment. */
export function TrainingPaymentDialog({
  training,
  payment,
  open,
  onClose,
}: {
  training: ApiTraining;
  payment?: ApiTrainingPayment | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        {open && <PaymentForm training={training} payment={payment ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function PaymentForm({ training, payment, onClose }: { training: ApiTraining; payment: ApiTrainingPayment | null; onClose: () => void }) {
  const save = useSaveTrainingPayment(training.id);
  const accountsQ = usePaymentAccounts();
  const accounts = (accountsQ.data?.results ?? []).filter((a) => a.is_active || a.id === payment?.account);
  // The rest of the price: what is still due, less the TDS not yet held back.
  const tdsLeft = Math.max(Number(training.tds_expected) - Number(training.tds_deducted), 0);
  const restTds = Math.min(tdsLeft, Number(training.due));
  const restAmount = Math.max(Number(training.due) - restTds, 0);
  const [form, setForm] = useState(() =>
    payment
      ? {
          date: payment.date,
          amount: String(Number(payment.amount)),
          tds: String(Number(payment.tds)),
          account: payment.account,
          reference: payment.reference,
          note: payment.note,
        }
      : { date: todayIso(), amount: amountText(restAmount), tds: amountText(restTds), account: accounts[0]?.id ?? null, reference: "", note: "" },
  );
  const [error, setError] = useState("");
  const set = <K extends keyof typeof form>(key: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setError("");
  };

  function submit() {
    if (!(Number(form.amount) > 0)) {
      setError("Enter the amount received.");
      return;
    }
    save.mutate(
      {
        id: payment?.id,
        body: {
          date: form.date || todayIso(),
          amount: form.amount,
          tds: form.tds.trim() || "0",
          account: form.account,
          reference: form.reference.trim(),
          note: form.note.trim(),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{payment ? "Edit payment" : "Record payment"}</DialogTitle>
      </DialogHeader>
      <form
        id="training-payment-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!payment && Number(training.due) > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
            <Chip
              active={form.amount === amountText(restAmount) && form.tds === amountText(restTds)}
              onClick={() => setForm((f) => ({ ...f, amount: amountText(restAmount), tds: amountText(restTds) }))}
            >
              Full balance · {money(training.due)}
            </Chip>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="pay-amount" required>
            Received
          </Label>
          <Input
            id="pay-amount"
            inputMode="decimal"
            value={form.amount}
            aria-invalid={!!error}
            onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))}
            autoFocus
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pay-tds">TDS held back</Label>
          <Input id="pay-tds" inputMode="decimal" value={form.tds} onChange={(e) => set("tds", e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pay-date">Date</Label>
          <Input id="pay-date" type="date" value={form.date} max={todayIso()} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="pay-ref">Reference</Label>
          <Input id="pay-ref" value={form.reference} onChange={(e) => set("reference", e.target.value)} placeholder="Cheque or transfer no." />
        </div>
        {accounts.length > 0 && (
          <div className="grid gap-2 sm:col-span-2">
            <Label>Account</Label>
            <div className="flex flex-wrap gap-1.5">
              {accounts.map((a) => (
                <Chip key={a.id} active={form.account === a.id} onClick={() => set("account", form.account === a.id ? null : a.id)}>
                  {a.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="pay-note">Note</Label>
          <Input id="pay-note" value={form.note} onChange={(e) => set("note", e.target.value)} />
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="training-payment-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {payment ? "Save" : "Record"}
        </Button>
      </DialogFooter>
    </>
  );
}
