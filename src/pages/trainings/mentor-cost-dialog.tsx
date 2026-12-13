import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRole } from "@/context/role";
import { useMentors, useSaveMentor, useSaveMentorCost } from "@/hooks/use-b2b-work";
import { hoursText, IN_HOUSE_HOURLY_RATE, money, todayIso } from "@/lib/b2b";
import type { ApiMentorCost, ApiTraining, MentorCostInput, MentorCostStatus } from "@/types/b2b";
import { ChoiceChips } from "@/pages/organizations/pickers";

const STATUSES: { value: MentorCostStatus; label: string }[] = [
  { value: "to_pay", label: "To pay" },
  { value: "paid", label: "Paid" },
];
const decimal = (v: string) => v.replace(/[^\d.]/g, "");

/** Who taught (part of) a training and what it cost: a new one for `training`, or edit `cost`. */
export function MentorCostDialog({
  training,
  cost,
  open,
  onClose,
}: {
  training: ApiTraining;
  cost?: ApiMentorCost | null;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        {open && <CostForm training={training} cost={cost ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function CostForm({ training, cost, onClose }: { training: ApiTraining; cost: ApiMentorCost | null; onClose: () => void }) {
  const { can } = useRole();
  const save = useSaveMentorCost();
  const addMentor = useSaveMentor();
  const mentorsQ = useMentors({ is_active: true });
  const mentors = useMemo(() => mentorsQ.data?.results ?? [], [mentorsQ.data]);
  const [form, setForm] = useState(() => ({
    mentor: cost?.mentor ?? null as number | null,
    topic: cost?.topic ?? (training.title || ""),
    hours: cost ? hoursText(cost.hours) : hoursText(training.hours),
    in_house: cost?.in_house ?? false,
    amount: cost?.amount != null ? String(Number(cost.amount)) : "",
    fuel: cost && Number(cost.fuel) ? String(Number(cost.fuel)) : "",
    status: cost?.status ?? ("to_pay" as MentorCostStatus),
    paid_on: cost?.paid_on ?? "",
    note: cost?.note ?? "",
  }));
  const [newName, setNewName] = useState<string | null>(null);
  const [error, setError] = useState("");
  const set = <K extends keyof typeof form>(key: K, v: (typeof form)[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setError("");
  };
  const mentor = mentors.find((m) => m.id === form.mentor);
  const rate = Number(mentor?.hourly_rate ?? 0) || IN_HOUSE_HOURLY_RATE;
  const estimate = form.in_house ? Number(form.hours || 0) * rate : 0;
  const options = useMemo(
    () => mentors.map((m) => ({ value: String(m.id), label: m.in_house ? `${m.name} · In-house` : m.name })),
    [mentors],
  );

  function pickMentor(id: number | null) {
    const m = mentors.find((x) => x.id === id);
    setForm((f) => ({ ...f, mentor: id, in_house: m ? m.in_house : f.in_house }));
    setError("");
  }

  function submit() {
    if (form.mentor == null) {
      setError("Pick the mentor.");
      return;
    }
    const body: MentorCostInput = {
      training: cost ? undefined : training.id,
      mentor: form.mentor,
      topic: form.topic.trim(),
      hours: form.hours.trim() || null,
      in_house: form.in_house,
      amount: form.in_house ? null : form.amount.trim() || null,
      fuel: form.fuel.trim() || "0",
      status: form.status,
      paid_on: form.status === "paid" ? form.paid_on || todayIso() : null,
      note: form.note.trim(),
    };
    save.mutate({ id: cost?.id, body }, { onSuccess: onClose });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{cost ? "Edit mentor" : "Add mentor"}</DialogTitle>
      </DialogHeader>
      <form
        id="mentor-cost-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2 sm:col-span-2">
          <Label required>Mentor</Label>
          {newName != null ? (
            <div className="flex gap-2">
              <Input aria-label="New mentor's name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" autoFocus />
              <Button
                type="button"
                variant="outline"
                loading={addMentor.isPending}
                disabled={!newName.trim() || addMentor.isPending}
                onClick={() =>
                  addMentor.mutate(
                    {
                      body: {
                        name: newName.trim(),
                        phone: "",
                        email: "",
                        courses: training.title,
                        in_house: form.in_house,
                        user: null,
                        hourly_rate: null,
                        notes: "",
                        is_active: true,
                      },
                    },
                    {
                      onSuccess: (m) => {
                        setNewName(null);
                        setForm((f) => ({ ...f, mentor: m.id, in_house: m.in_house }));
                      },
                    },
                  )
                }
              >
                Add
              </Button>
              <Button type="button" variant="ghost" onClick={() => setNewName(null)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Combobox
              value={form.mentor != null ? String(form.mentor) : ""}
              onChange={(v) => pickMentor(v ? Number(v) : null)}
              options={options}
              placeholder="Pick a mentor"
              searchPlaceholder="Search mentors…"
              emptyText="No mentor found."
              selectedLabel={cost?.mentor_name}
              footer={
                can("mentors.add") ? (
                  <button
                    type="button"
                    className="hover:bg-accent flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                    onClick={() => setNewName("")}
                  >
                    <Plus className="size-4" /> New mentor
                  </button>
                ) : undefined
              }
            />
          )}
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="cost-topic">Taught</Label>
          <Input id="cost-topic" value={form.topic} onChange={(e) => set("topic", e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="cost-hours">Hours</Label>
          <Input id="cost-hours" inputMode="decimal" value={form.hours} onChange={(e) => set("hours", decimal(e.target.value))} />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
          <Checkbox checked={form.in_house} onCheckedChange={(on) => set("in_house", on === true)} />
          In-house
        </label>
        {form.in_house ? (
          <p className="text-muted-foreground text-sm sm:col-span-2">
            Cost {money(estimate)} ({hoursText(form.hours) || 0} h × {money(rate)})
          </p>
        ) : (
          <div className="grid gap-2">
            <Label htmlFor="cost-amount">Fee</Label>
            <Input id="cost-amount" inputMode="decimal" value={form.amount} onChange={(e) => set("amount", decimal(e.target.value))} />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="cost-fuel">Fuel</Label>
          <Input id="cost-fuel" inputMode="decimal" value={form.fuel} onChange={(e) => set("fuel", decimal(e.target.value))} />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label>Payment</Label>
          <div className="flex flex-wrap items-center gap-2">
            <ChoiceChips options={STATUSES} value={form.status} onChange={(v) => set("status", v)} />
            {form.status === "paid" && (
              <Input
                aria-label="Paid on"
                type="date"
                value={form.paid_on || todayIso()}
                max={todayIso()}
                onChange={(e) => set("paid_on", e.target.value)}
                className="h-8 w-auto"
              />
            )}
          </div>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="cost-note">Note</Label>
          <Input id="cost-note" value={form.note} onChange={(e) => set("note", e.target.value)} />
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="mentor-cost-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {cost ? "Save" : "Add"}
        </Button>
      </DialogFooter>
    </>
  );
}
