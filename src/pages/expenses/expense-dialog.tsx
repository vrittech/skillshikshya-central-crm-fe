import { useState } from "react";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useSaveExpense, useTrainings, useVisits } from "@/hooks/use-b2b-work";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { useTeam } from "@/hooks/use-team";
import { daysAgoIso, todayIso, visitKindLabel } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { ChoiceChips, OrganizationPicker } from "@/pages/organizations/pickers";
import { EXPENSE_CATEGORIES, type ApiExpense, type ExpenseCategory, type ExpenseInput, type ExpenseStatus } from "@/types/b2b";

const STATUSES: { value: ExpenseStatus; label: string }[] = [
  { value: "paid", label: "Paid" },
  { value: "to_pay", label: "To pay" },
];

const PLACEHOLDER: Record<ExpenseCategory, string> = {
  sponsorship: "IT Meet 2026",
  travel: "Bus tickets to Ilam",
  fuel: "Fuel for the visit",
  food: "Lunch on the way",
  stay: "Hotel, 2 nights",
  software: "CapCut IDs ×9, batch 6",
  marketing: "Stall banner",
  other: "",
};

/** Where an expense opened from fixes its organization (and training or visit). */
export interface ExpenseFor {
  lead?: { id: number; name: string } | null;
  training?: { id: number; title: string } | null;
  visit?: { id: number; date: string } | null;
}

/** Add an expense (for an organization, a training or a visit, or none) or edit one. */
export function ExpenseDialog({
  open,
  onClose,
  expense,
  preset,
}: {
  open: boolean;
  onClose: () => void;
  expense?: ApiExpense | null;
  preset?: ExpenseFor & { category?: ExpenseCategory };
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {open && <ExpenseForm expense={expense ?? null} preset={preset ?? {}} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ExpenseForm({
  expense,
  preset,
  onClose,
}: {
  expense: ApiExpense | null;
  preset: ExpenseFor & { category?: ExpenseCategory };
  onClose: () => void;
}) {
  const { user } = useAuth();
  const team = useTeam();
  const save = useSaveExpense();
  const accountsQ = usePaymentAccounts();
  const accounts = (accountsQ.data?.results ?? []).filter((a) => a.is_active || a.id === expense?.account);
  // Opened from a training or a visit: those stay fixed.
  const fixedLead = !!(preset.lead || preset.training || preset.visit);
  const [orgId, setOrgId] = useState<number | null>(expense?.lead ?? preset.lead?.id ?? null);
  const [orgName, setOrgName] = useState(expense?.lead_name ?? preset.lead?.name ?? "");
  const [form, setForm] = useState<ExpenseInput>(() =>
    expense
      ? {
          date: expense.date,
          category: expense.category,
          title: expense.title,
          amount: String(Number(expense.amount)),
          lead: expense.lead,
          training: expense.training,
          visit: expense.visit,
          vendor: expense.vendor,
          spent_by: expense.spent_by,
          status: expense.status,
          paid_on: expense.paid_on,
          account: expense.account,
          note: expense.note,
        }
      : {
          date: preset.visit?.date ?? todayIso(),
          category: preset.category ?? (preset.visit ? "fuel" : preset.training ? "travel" : "other"),
          title: "",
          amount: "",
          lead: preset.lead?.id ?? null,
          training: preset.training?.id ?? null,
          visit: preset.visit?.id ?? null,
          vendor: "",
          spent_by: user?.id ?? null,
          status: "paid",
          paid_on: null,
          account: null,
          note: "",
        },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof ExpenseInput>(key: K, v: ExpenseInput[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  // The organization's trainings and recent visits, to link the expense to.
  const showLinks = orgId != null && !preset.training && !preset.visit;
  const trainingsQ = useTrainings({ lead: orgId ?? undefined, page_size: 20 }, showLinks);
  const trainings = (trainingsQ.data?.results ?? []).filter((t) => t.status !== "cancelled" || t.id === form.training);
  const tripLike = form.category === "fuel" || form.category === "travel" || form.category === "food";
  const visitsQ = useVisits({ lead: orgId ?? undefined, page_size: 6 }, showLinks && tripLike);
  const visits = visitsQ.data?.results ?? [];

  const dateChips = [
    { value: todayIso(), label: "Today" },
    { value: daysAgoIso(1), label: "Yesterday" },
  ];

  function submit() {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = "Enter what it was for.";
    if (!(Number(form.amount) > 0)) e.amount = "Enter the amount.";
    if (!form.date) e.date = "Pick the date.";
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    const body: ExpenseInput = {
      ...form,
      title: form.title.trim(),
      vendor: form.vendor.trim(),
      note: form.note.trim(),
      lead: orgId,
      training: orgId == null ? null : form.training,
      visit: orgId == null ? null : form.visit,
      paid_on: form.status === "paid" ? form.paid_on || form.date : null,
      account: form.status === "paid" ? form.account : null,
    };
    save.mutate({ id: expense?.id, body }, { onSuccess: onClose });
  }

  const linkedTo = preset.training
    ? preset.training.title
    : preset.visit
      ? `Visit on ${formatDate(preset.visit.date)}`
      : null;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{expense ? "Edit expense" : "Add expense"}</DialogTitle>
        {fixedLead && (
          <p className="text-muted-foreground text-sm">{[orgName, linkedTo].filter(Boolean).join(" · ")}</p>
        )}
      </DialogHeader>
      <form
        id="expense-form"
        className="grid gap-4 sm:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2 sm:col-span-6">
          <Label>Category</Label>
          <ChoiceChips options={EXPENSE_CATEGORIES} value={form.category} onChange={(v) => set("category", v)} />
        </div>
        <div className="grid gap-2 sm:col-span-4">
          <Label htmlFor="expense-title" required>
            What
          </Label>
          <Input
            id="expense-title"
            value={form.title}
            aria-invalid={!!errors.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder={PLACEHOLDER[form.category]}
            autoFocus
          />
          {errors.title && <p className="text-destructive text-xs">{errors.title}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="expense-amount" required>
            Amount
          </Label>
          <Input
            id="expense-amount"
            inputMode="decimal"
            value={form.amount}
            aria-invalid={!!errors.amount}
            onChange={(e) => set("amount", e.target.value.replace(/[^\d.]/g, ""))}
          />
          {errors.amount && <p className="text-destructive text-xs">{errors.amount}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-6">
          <Label htmlFor="expense-date" required>
            Date
          </Label>
          <div className="flex flex-wrap items-center gap-1.5">
            {dateChips.map((d) => (
              <Chip key={d.label} active={form.date === d.value} onClick={() => set("date", d.value)}>
                {d.label}
              </Chip>
            ))}
            <Input
              id="expense-date"
              type="date"
              value={form.date}
              onChange={(e) => set("date", e.target.value)}
              className="w-44"
            />
          </div>
          {errors.date && <p className="text-destructive text-xs">{errors.date}</p>}
        </div>

        {!fixedLead && (
          <div className="grid gap-2 sm:col-span-6">
            <Label>Organization</Label>
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <OrganizationPicker
                  value={orgId}
                  selectedLabel={orgName || undefined}
                  onChange={(id, name) => {
                    setOrgId(id);
                    setOrgName(name);
                    setForm((f) => ({ ...f, training: null, visit: null }));
                  }}
                />
              </div>
              {orgId != null && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOrgId(null);
                    setOrgName("");
                    setForm((f) => ({ ...f, training: null, visit: null }));
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
        )}
        {showLinks && trainings.length > 0 && (
          <div className="grid gap-2 sm:col-span-6">
            <Label>Training</Label>
            <div className="flex flex-wrap gap-1.5">
              {trainings.map((t) => (
                <Chip key={t.id} active={form.training === t.id} onClick={() => set("training", form.training === t.id ? null : t.id)}>
                  {t.title}
                </Chip>
              ))}
            </div>
          </div>
        )}
        {showLinks && tripLike && visits.length > 0 && (
          <div className="grid gap-2 sm:col-span-6">
            <Label>Visit</Label>
            <div className="flex flex-wrap gap-1.5">
              {visits.map((v) => (
                <Chip
                  key={v.id}
                  active={form.visit === v.id}
                  onClick={() =>
                    // The fuel was spent on the visit's day.
                    form.visit === v.id ? set("visit", null) : setForm((f) => ({ ...f, visit: v.id, date: v.date }))
                  }
                >
                  {formatDate(v.date)} · {visitKindLabel(v.kind)}
                </Chip>
              ))}
            </div>
          </div>
        )}

        <div className="grid gap-2 sm:col-span-3">
          <Label htmlFor="expense-vendor">Paid to</Label>
          <Input
            id="expense-vendor"
            value={form.vendor}
            onChange={(e) => set("vendor", e.target.value)}
            placeholder={form.category === "software" ? "Gurkha Tools" : form.category === "sponsorship" ? orgName : ""}
          />
        </div>
        <div className="grid gap-2 sm:col-span-6">
          <Label>Spent by</Label>
          <div className="flex flex-wrap gap-1.5">
            {team.map((p) => (
              <Chip key={p.id} active={form.spent_by === p.id} onClick={() => set("spent_by", form.spent_by === p.id ? null : p.id)}>
                {p.name}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid gap-2 sm:col-span-3">
          <Label>Status</Label>
          <ChoiceChips options={STATUSES} value={form.status} onChange={(v) => set("status", v)} />
        </div>
        {form.status === "paid" && (
          <div className="grid gap-2 sm:col-span-3">
            <Label htmlFor="expense-paid-on">Paid on</Label>
            <Input
              id="expense-paid-on"
              type="date"
              value={form.paid_on ?? form.date}
              onChange={(e) => set("paid_on", e.target.value || null)}
            />
          </div>
        )}
        {form.status === "paid" && accounts.length > 0 && (
          <div className="grid gap-2 sm:col-span-6">
            <Label>From account</Label>
            <div className="flex flex-wrap gap-1.5">
              {accounts.map((a) => (
                <Chip key={a.id} active={form.account === a.id} onClick={() => set("account", form.account === a.id ? null : a.id)}>
                  {a.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2 sm:col-span-6">
          <Label htmlFor="expense-note">Note</Label>
          <Textarea id="expense-note" rows={2} value={form.note} onChange={(e) => set("note", e.target.value)} />
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="expense-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {expense ? "Save" : "Add expense"}
        </Button>
      </DialogFooter>
    </>
  );
}
