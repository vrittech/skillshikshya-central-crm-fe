import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useContacts, useOrganization } from "@/hooks/use-b2b";
import { useSaveTraining } from "@/hooks/use-b2b-work";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { DEFAULT_TDS_PERCENT, hoursText, money, priceOf, stageNamed, todayIso } from "@/lib/b2b";
import { leadsService } from "@/services/leads.service";
import { TRAINING_STATUSES, TRAINING_VAT, type ApiTraining, type TrainingInput, type TrainingStatus } from "@/types/b2b";
import type { ApiLead } from "@/types/leads-api";
import { ChoiceChips, OrganizationPicker } from "./pickers";
import { useTeam } from "@/hooks/use-team";

/** The stage a training in this state moves the organization to. */
const STAGE_FOR: Partial<Record<TrainingStatus, string>> = {
  confirmed: "Training running",
  running: "Training running",
  completed: "Completed",
};

const num = (v: string) => (v.trim() === "" ? null : v.trim());

/** Add a training (to `lead`, or pick the organization), or edit one (`training`). */
export function TrainingDialog({
  open,
  onClose,
  lead,
  training,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  lead?: ApiLead | null;
  training?: ApiTraining | null;
  onSaved?: (t: ApiTraining) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {open && <TrainingForm lead={lead ?? null} training={training ?? null} onClose={onClose} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  );
}

interface Form {
  title: string;
  hours: string;
  days: string;
  amount: string;
  vat: TrainingInput["vat"];
  tds_percent: string;
  status: TrainingStatus;
  start_date: string;
  end_date: string;
  contact: number | null;
  owner: string;
  notes: string;
}

function TrainingForm({
  lead,
  training,
  onClose,
  onSaved,
}: {
  lead: ApiLead | null;
  training: ApiTraining | null;
  onClose: () => void;
  onSaved?: (t: ApiTraining) => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const team = useTeam();
  const save = useSaveTraining();
  const [orgId, setOrgId] = useState<number | null>(training?.lead ?? lead?.id ?? null);
  const [orgName, setOrgName] = useState(training?.lead_name ?? lead?.full_name ?? "");
  const [form, setForm] = useState<Form>(() =>
    training
      ? {
          title: training.title,
          hours: hoursText(training.hours),
          days: training.days != null ? String(training.days) : "",
          amount: String(Number(training.amount)),
          vat: training.vat,
          tds_percent: String(Number(training.tds_percent)),
          status: training.status,
          start_date: training.start_date ?? "",
          end_date: training.end_date ?? "",
          contact: training.contact,
          owner: training.owner != null ? String(training.owner) : "",
          notes: training.notes,
        }
      : {
          title: "",
          hours: "",
          days: "",
          amount: "",
          vat: "excluded",
          tds_percent: DEFAULT_TDS_PERCENT,
          status: "confirmed",
          start_date: "",
          end_date: "",
          contact: null,
          owner: user ? String(user.id) : "",
          notes: "",
        },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof Form>(key: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const contactsQ = useContacts(orgId ?? undefined);
  const contacts = contactsQ.data ?? [];
  const orgQ = useOrganization(lead ? undefined : (orgId ?? undefined));
  const org = lead ?? orgQ.data ?? null;
  const price = useMemo(
    () => priceOf(Number(form.amount || 0), form.vat, Number(form.tds_percent || 0)),
    [form.amount, form.vat, form.tds_percent],
  );

  // Move the organization on to the stage this training means, when that is a step forward.
  const statusesQ = useLeadStatuses();
  const stages = (statusesQ.data?.results ?? []).filter((s) => s.is_active);
  const target = STAGE_FOR[form.status] ? stageNamed(stages, STAGE_FOR[form.status] as string) : undefined;
  const current = stages.find((s) => s.id === org?.status);
  const forward = !!target && target.id !== org?.status && (!current || target.sort_order > current.sort_order);
  const [moveStage, setMoveStage] = useState(true);

  function submit() {
    const e: Record<string, string> = {};
    if (orgId == null) e.org = "Pick the organization.";
    if (!form.title.trim()) e.title = "Enter what the training is.";
    if (form.amount.trim() !== "" && !(Number(form.amount) >= 0)) e.amount = "Enter the price.";
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const body: TrainingInput = {
      lead: training ? undefined : (orgId as number),
      title: form.title.trim(),
      hours: num(form.hours),
      days: form.days.trim() ? Number(form.days) : null,
      amount: form.amount.trim() || "0",
      vat: form.vat,
      tds_percent: form.tds_percent.trim() || "0",
      status: form.status,
      start_date: form.start_date || null,
      end_date: form.end_date || (form.status === "completed" && !training?.end_date ? todayIso() : null),
      contact: form.contact,
      owner: form.owner ? Number(form.owner) : null,
      notes: form.notes.trim(),
    };
    save.mutate(
      { id: training?.id, body },
      {
        onSuccess: async (saved) => {
          if (forward && moveStage && target && orgId != null) {
            await leadsService
              .update(orgId, { status: target.id })
              .then(() => {
                void qc.invalidateQueries({ queryKey: ["lead"] });
                void qc.invalidateQueries({ queryKey: ["leads"] });
              })
              .catch(() => toast.error("The stage was not changed"));
          }
          onSaved?.(saved);
          onClose();
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{training ? "Edit training" : "Add training"}</DialogTitle>
      </DialogHeader>
      <form
        id="training-form"
        className="grid gap-4 sm:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!lead && (
          <div className="grid gap-2 sm:col-span-6">
            <Label required>Organization</Label>
            <OrganizationPicker
              value={orgId}
              selectedLabel={orgName || undefined}
              disabled={!!training}
              onChange={(id, name) => {
                setOrgId(id);
                setOrgName(name);
                set("contact", null);
              }}
            />
            {errors.org && <p className="text-destructive text-xs">{errors.org}</p>}
          </div>
        )}
        <div className="grid gap-2 sm:col-span-4">
          <Label htmlFor="training-title" required>
            Training
          </Label>
          <Input
            id="training-title"
            value={form.title}
            aria-invalid={!!errors.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Advance MS Office"
            autoFocus
          />
          {errors.title && <p className="text-destructive text-xs">{errors.title}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-1">
          <Label htmlFor="training-hours">Hours</Label>
          <Input id="training-hours" inputMode="decimal" value={form.hours} onChange={(e) => set("hours", e.target.value)} />
        </div>
        <div className="grid gap-2 sm:col-span-1">
          <Label htmlFor="training-days">Days</Label>
          <Input id="training-days" inputMode="numeric" value={form.days} onChange={(e) => set("days", e.target.value.replace(/\D/g, ""))} />
        </div>

        <div className="grid gap-2 sm:col-span-3">
          <Label htmlFor="training-amount">Price</Label>
          <Input
            id="training-amount"
            inputMode="decimal"
            value={form.amount}
            aria-invalid={!!errors.amount}
            onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="60000"
          />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label>VAT</Label>
          <ChoiceChips options={TRAINING_VAT} value={form.vat} onChange={(v) => set("vat", v)} />
        </div>
        <div className="grid gap-2 sm:col-span-1">
          <Label htmlFor="training-tds">TDS %</Label>
          <Input id="training-tds" inputMode="decimal" value={form.tds_percent} onChange={(e) => set("tds_percent", e.target.value.replace(/[^\d.]/g, ""))} />
        </div>
        {Number(form.amount) > 0 && (
          <dl className="bg-surface-container-low grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border p-3 text-sm sm:col-span-6 sm:grid-cols-4">
            {[
              ["Before VAT", price.taxable],
              ["VAT 13%", price.vat],
              ["Total", price.total],
              ["After TDS", price.inHand],
            ].map(([label, value]) => (
              <div key={label as string}>
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="font-medium tabular-nums">{money(value)}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="grid gap-2 sm:col-span-6">
          <Label>Status</Label>
          <ChoiceChips options={TRAINING_STATUSES} value={form.status} onChange={(v) => set("status", v)} />
        </div>
        <div className="grid gap-2 sm:col-span-3">
          <Label htmlFor="training-start">Starts</Label>
          <Input id="training-start" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
        </div>
        <div className="grid gap-2 sm:col-span-3">
          <Label htmlFor="training-end">Completed on</Label>
          <Input id="training-end" type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} />
        </div>
        {contacts.length > 0 && (
          <div className="grid gap-2 sm:col-span-6">
            <Label>Contact person</Label>
            <div className="flex flex-wrap gap-1.5">
              {contacts.map((c) => (
                <Chip key={c.id} active={form.contact === c.id} onClick={() => set("contact", form.contact === c.id ? null : c.id)}>
                  {c.name}
                  {c.designation && <span className="opacity-70"> · {c.designation}</span>}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:col-span-3">
          <Label>Owner</Label>
          <Combobox
            value={form.owner}
            onChange={(v) => set("owner", v)}
            options={team.map((p) => ({ value: String(p.id), label: p.name }))}
            placeholder="No one"
            searchPlaceholder="Search people…"
            emptyText="No one found."
            selectedLabel={training?.owner_name ?? undefined}
          />
        </div>
        <div className="grid gap-2 sm:col-span-6">
          <Label htmlFor="training-notes">Notes</Label>
          <Textarea id="training-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
        {forward && target && (
          <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-6">
            <Checkbox checked={moveStage} onCheckedChange={(on) => setMoveStage(on === true)} />
            Move to {target.name}
          </label>
        )}
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="training-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {training ? "Save" : "Add training"}
        </Button>
      </DialogFooter>
    </>
  );
}
