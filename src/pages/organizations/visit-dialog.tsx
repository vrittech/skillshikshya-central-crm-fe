import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useContacts, useOrganization } from "@/hooks/use-b2b";
import { useSaveVisit, useTrainings } from "@/hooks/use-b2b-work";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { daysAgoIso, stageNamed, todayIso } from "@/lib/b2b";
import { leadsService } from "@/services/leads.service";
import { VISIT_KINDS, VISIT_MODES, type ApiVisit, type VisitInput, type VisitKind } from "@/types/b2b";
import type { ApiLead } from "@/types/leads-api";
import { ChoiceChips, OrganizationPicker, PeopleChips } from "./pickers";
import { useTeam } from "@/hooks/use-team";

/** The stage a visit of this kind moves the organization to. */
const STAGE_FOR: Partial<Record<VisitKind, string>> = { meeting: "Meeting", mou: "MOU signed" };

/** Add a visit (to `lead`, or pick the organization), or edit one (`visit`). */
export function VisitDialog({
  open,
  onClose,
  lead,
  visit,
}: {
  open: boolean;
  onClose: () => void;
  lead?: ApiLead | null;
  visit?: ApiVisit | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {open && <VisitForm lead={lead ?? null} visit={visit ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function VisitForm({ lead, visit, onClose }: { lead: ApiLead | null; visit: ApiVisit | null; onClose: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const team = useTeam();
  const save = useSaveVisit();
  const [orgId, setOrgId] = useState<number | null>(visit?.lead ?? lead?.id ?? null);
  const [orgName, setOrgName] = useState(visit?.lead_name ?? lead?.full_name ?? "");
  const [form, setForm] = useState<VisitInput>(() =>
    visit
      ? {
          date: visit.date,
          kind: visit.kind,
          mode: visit.mode,
          contact: visit.contact,
          met: visit.met,
          notes: visit.notes,
          team: visit.team,
          riders: visit.riders,
          training: visit.training,
        }
      : {
          date: todayIso(),
          kind: "meeting",
          mode: "physical",
          contact: null,
          met: "",
          notes: "",
          team: user ? [user.id] : [],
          riders: [],
          training: null,
        },
  );
  const [someoneElse, setSomeoneElse] = useState(!!visit?.met && visit.contact == null);
  const set = <K extends keyof VisitInput>(key: K, v: VisitInput[K]) => setForm((f) => ({ ...f, [key]: v }));

  const contactsQ = useContacts(orgId ?? undefined);
  const trainingsQ = useTrainings({ lead: orgId ?? undefined, page_size: 50 }, orgId != null);
  const orgQ = useOrganization(lead ? undefined : (orgId ?? undefined));
  const org = lead ?? orgQ.data ?? null;
  const contacts = contactsQ.data ?? [];
  const trainings = (trainingsQ.data?.results ?? []).filter((t) => t.status !== "cancelled" || t.id === form.training);

  // Move the organization on to the stage this kind of visit means, when that is a step forward.
  const statusesQ = useLeadStatuses();
  const stages = (statusesQ.data?.results ?? []).filter((s) => s.is_active);
  const target = STAGE_FOR[form.kind] ? stageNamed(stages, STAGE_FOR[form.kind] as string) : undefined;
  const current = stages.find((s) => s.id === org?.status);
  const forward = !!target && target.id !== org?.status && (!current || target.sort_order > current.sort_order);
  const [moveStage, setMoveStage] = useState(true);

  const teamPeople = team.filter((p) => form.team.includes(p.id));
  const showTraining = form.kind === "workshop" || form.kind === "training" || form.training != null;

  function submit() {
    if (orgId == null) {
      toast.error("Pick the organization.");
      return;
    }
    if (!form.date) {
      toast.error("Enter the date.");
      return;
    }
    const body: VisitInput = {
      ...form,
      lead: visit ? undefined : orgId,
      met: someoneElse || form.contact == null ? form.met.trim() : "",
      contact: someoneElse ? null : form.contact,
      notes: form.notes.trim(),
      riders: form.riders.filter((r) => form.team.includes(r)),
    };
    save.mutate(
      { id: visit?.id, body },
      {
        onSuccess: async () => {
          if (!visit && forward && moveStage && target) {
            await leadsService
              .update(orgId, { status: target.id })
              .then(() => {
                void qc.invalidateQueries({ queryKey: ["lead"] });
                void qc.invalidateQueries({ queryKey: ["leads"] });
              })
              .catch(() => toast.error("The stage was not changed"));
          }
          onClose();
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{visit ? "Edit visit" : "Add visit"}</DialogTitle>
      </DialogHeader>
      <form
        id="visit-form"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {!lead && (
          <div className="grid gap-2">
            <Label required>Organization</Label>
            <OrganizationPicker
              value={orgId}
              selectedLabel={orgName || undefined}
              disabled={!!visit}
              onChange={(id, name) => {
                setOrgId(id);
                setOrgName(name);
                setForm((f) => ({ ...f, contact: null, training: null }));
              }}
            />
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="visit-date" required>
            Date
          </Label>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip active={form.date === todayIso()} onClick={() => set("date", todayIso())}>
              Today
            </Chip>
            <Chip active={form.date === daysAgoIso(1)} onClick={() => set("date", daysAgoIso(1))}>
              Yesterday
            </Chip>
            <Input
              id="visit-date"
              type="date"
              value={form.date}
              max={todayIso()}
              onChange={(e) => set("date", e.target.value)}
              className="h-8 w-auto"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label>Kind</Label>
            <ChoiceChips options={VISIT_KINDS} value={form.kind} onChange={(v) => set("kind", v)} />
          </div>
          <div className="grid gap-2">
            <Label>Where</Label>
            <ChoiceChips options={VISIT_MODES} value={form.mode} onChange={(v) => set("mode", v)} />
          </div>
        </div>
        <div className="grid gap-2">
          <Label>Met</Label>
          <div className="flex flex-wrap gap-1.5">
            {contacts.map((c) => (
              <Chip
                key={c.id}
                active={!someoneElse && form.contact === c.id}
                onClick={() => {
                  setSomeoneElse(false);
                  set("contact", form.contact === c.id ? null : c.id);
                }}
              >
                {c.name}
                {c.designation && <span className="opacity-70"> · {c.designation}</span>}
              </Chip>
            ))}
            <Chip
              active={someoneElse || (contacts.length === 0 && orgId != null)}
              onClick={() => {
                setSomeoneElse(true);
                set("contact", null);
              }}
            >
              Someone else
            </Chip>
          </div>
          {(someoneElse || contacts.length === 0) && (
            <Input aria-label="Who we met" value={form.met} onChange={(e) => set("met", e.target.value)} placeholder="Name, designation" />
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label>Team</Label>
            <PeopleChips people={team} value={form.team} onChange={(v) => set("team", v)} />
          </div>
          <div className="grid gap-2">
            <Label>Ride</Label>
            {teamPeople.length > 0 ? (
              <PeopleChips people={teamPeople} value={form.riders} onChange={(v) => set("riders", v)} />
            ) : (
              <p className="text-muted-foreground text-sm">—</p>
            )}
          </div>
        </div>
        {showTraining && trainings.length > 0 && (
          <div className="grid gap-2">
            <Label>Session of</Label>
            <div className="flex flex-wrap gap-1.5">
              {trainings.map((t) => (
                <Chip key={t.id} active={form.training === t.id} onClick={() => set("training", form.training === t.id ? null : t.id)}>
                  {t.title}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="visit-notes">Notes</Label>
          <Textarea id="visit-notes" rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
        {!visit && forward && target && (
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={moveStage} onCheckedChange={(on) => setMoveStage(on === true)} />
            Move to {target.name}
          </label>
        )}
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="visit-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {visit ? "Save" : "Add visit"}
        </Button>
      </DialogFooter>
    </>
  );
}
