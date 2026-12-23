import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useOtjPartners, useSaveOtjBatch } from "@/hooks/use-otj";
import { fieldErrorsOf } from "@/lib/api";
import type { OtjBatch, OtjBatchPayload, OtjBatchStatus } from "@/types/otj";
import { STATUS_OPTIONS } from "./format";
import { FieldError } from "./parts";

interface BatchForm {
  partner: string;
  name: string;
  start_date: string;
  end_date: string;
  fee_per_student: string;
  status: OtjBatchStatus;
  notes: string;
}

/**
 * Make an OTJ batch for a partner, or edit one. The partner can't change
 * after it is made. A new batch opens its page.
 */
export function OtjBatchDialog({
  open,
  onClose,
  batch,
  partnerId,
}: {
  open: boolean;
  onClose: () => void;
  /** null = a new batch. */
  batch: OtjBatch | null;
  /** The partner to start a new batch with (the partner page). */
  partnerId?: number;
}) {
  const navigate = useNavigate();
  const partnersQ = useOtjPartners({ is_active: true }, open && batch == null);
  const partners = partnersQ.data?.results ?? [];
  const save = useSaveOtjBatch();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<BatchForm>({
    partner: "",
    name: "",
    start_date: "",
    end_date: "",
    fee_per_student: "",
    status: "upcoming",
    notes: "",
  });

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setForm(
      batch
        ? {
            partner: String(batch.partner),
            name: batch.name,
            start_date: batch.start_date ?? "",
            end_date: batch.end_date ?? "",
            fee_per_student: String(Number(batch.fee_per_student)),
            status: batch.status,
            notes: batch.notes ?? "",
          }
        : {
            partner: partnerId != null ? String(partnerId) : "",
            name: "",
            start_date: "",
            end_date: "",
            fee_per_student: "",
            status: "upcoming",
            notes: "",
          },
    );
  }, [open, batch, partnerId]);

  const set = <K extends keyof BatchForm>(key: K, value: BatchForm[K]) => setForm((f) => ({ ...f, [key]: value }));
  const feeN = Number(form.fee_per_student || 0);
  const feeError = form.fee_per_student && feeN < 0 ? "Can't be below 0" : null;
  const datesError =
    form.start_date && form.end_date && form.end_date < form.start_date ? "Ends before it starts" : null;
  const valid = !!form.partner && !!form.name.trim() && !feeError && !datesError;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const payload: OtjBatchPayload = {
      name: form.name.trim(),
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      fee_per_student: String(feeN),
      status: form.status,
      notes: form.notes.trim(),
      ...(batch ? {} : { partner: Number(form.partner) }),
    };
    save.mutate(
      { id: batch?.id, payload },
      {
        onSuccess: (saved) => {
          onClose();
          if (!batch) navigate(`/otj/batches/${saved.id}`);
        },
        onError: (err) => setErrors(fieldErrorsOf(err)),
      },
    );
  }

  const fixedPartner = batch != null;
  const partnerName = batch?.partner_name;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{batch ? `Edit ${batch.name}` : "New OTJ batch"}</DialogTitle>
          <DialogDescription>
            {batch ? partnerName : "A group of students the partner sends and pays for."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {!fixedPartner && (
              <div className="grid gap-2 sm:col-span-2">
                <Label required>Partner</Label>
                <Select value={form.partner || undefined} onValueChange={(v) => set("partner", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder={partnersQ.isLoading ? "Loading partners…" : "Select partner"} />
                  </SelectTrigger>
                  <SelectContent>
                    {partners.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!partnersQ.isLoading && partners.length === 0 && (
                  <p className="text-muted-foreground text-xs">Add a partner first (Manage partners).</p>
                )}
                <FieldError>{errors.partner}</FieldError>
              </div>
            )}
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="otj-batch-name" required>
                Name
              </Label>
              <Input
                id="otj-batch-name"
                required
                placeholder="BIT 2026"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
              <FieldError>{errors.name}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="otj-batch-start">Starts</Label>
              <Input
                id="otj-batch-start"
                type="date"
                value={form.start_date}
                onChange={(e) => set("start_date", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="otj-batch-end">Ends</Label>
              <Input
                id="otj-batch-end"
                type="date"
                min={form.start_date || undefined}
                value={form.end_date}
                onChange={(e) => set("end_date", e.target.value)}
              />
              <FieldError>{datesError ?? errors.end_date}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="otj-batch-fee">Fee per student (NPR)</Label>
              <Input
                id="otj-batch-fee"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="15000"
                value={form.fee_per_student}
                onChange={(e) => set("fee_per_student", e.target.value)}
              />
              <FieldError>{feeError ?? errors.fee_per_student}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v as OtjBatchStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUS_OPTIONS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="otj-batch-notes">Notes</Label>
              <Textarea id="otj-batch-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
          </div>
          {batch && (
            <p className="text-muted-foreground text-xs">
              The fee per student is the default for new students; each student keeps their own fee.
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={save.isPending} disabled={!valid || save.isPending}>
              {batch ? "Save" : "Create batch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
