import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { useNameMatch, useSectors } from "@/hooks/use-b2b";
import { useLeadSources, useLeadStatuses } from "@/hooks/use-lead-config";
import { usePhoneMatch } from "@/hooks/use-leads";
import { useCounselors } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import { blockNonPhoneInput, cleanPhoneInput } from "@/lib/phone";
import { phoneMatchOf } from "@/lib/phone-match";
import { contactsService } from "@/services/b2b.service";
import { leadsService } from "@/services/leads.service";
import type { ApiLead, ApiLeadPayload, ApiPhoneMatch } from "@/types/leads-api";

interface OrgForm {
  full_name: string;
  sector: string;
  phone: string;
  secondary_phone: string;
  email: string;
  website: string;
  address: string;
  status: string;
  assigned_counselor: string;
  source: string;
  notes: string;
}

interface FirstContact {
  name: string;
  designation: string;
  phone: string;
  email: string;
}

const EMPTY: OrgForm = {
  full_name: "",
  sector: "",
  phone: "",
  secondary_phone: "",
  email: "",
  website: "",
  address: "",
  status: "",
  assigned_counselor: "",
  source: "",
  notes: "",
};
const NO_CONTACT: FirstContact = { name: "", designation: "", phone: "", email: "" };
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function formOf(lead: ApiLead): OrgForm {
  const id = (v: number | null | undefined) => (v != null ? String(v) : "");
  return {
    full_name: lead.full_name ?? "",
    sector: id(lead.sector),
    phone: lead.phone ?? "",
    secondary_phone: lead.secondary_phone ?? "",
    email: lead.email ?? "",
    website: lead.website ?? "",
    address: lead.address ?? "",
    status: id(lead.status),
    assigned_counselor: id(lead.assigned_counselor),
    source: id(lead.source),
    notes: lead.notes ?? "",
  };
}

function payloadOf(f: OrgForm): ApiLeadPayload {
  const num = (v: string) => (v ? Number(v) : null);
  const text = (v: string) => v.trim() || null;
  return {
    full_name: f.full_name.trim(),
    sector: num(f.sector),
    phone: text(f.phone),
    secondary_phone: text(f.secondary_phone),
    email: text(f.email),
    website: f.website.trim(),
    address: text(f.address),
    status: num(f.status),
    assigned_counselor: num(f.assigned_counselor),
    source: num(f.source),
    notes: text(f.notes),
  };
}

/** New organization, or edit one (`lead`). A new one can have its first contact person. */
export function OrganizationFormDialog({
  open,
  onClose,
  lead,
}: {
  open: boolean;
  onClose: () => void;
  lead?: ApiLead | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {/* Mounted only while open, so each one starts from the lead or empty. */}
        {open && <OrganizationForm lead={lead ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function OrganizationForm({ lead, onClose }: { lead: ApiLead | null; onClose: () => void }) {
  const editing = lead != null;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [form, setForm] = useState<OrgForm>(() => (lead ? formOf(lead) : EMPTY));
  const [contact, setContact] = useState<FirstContact>(NO_CONTACT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof OrgForm>(key: K, v: OrgForm[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  const sectorsQ = useSectors();
  const statusesQ = useLeadStatuses();
  const sourcesQ = useLeadSources();
  const [ownerSearch, setOwnerSearch] = useState("");
  const ownersQ = useCounselors(ownerSearch);
  const sectors = (sectorsQ.data?.results ?? []).filter((s) => s.is_active || String(s.id) === form.sector);
  const stages = (statusesQ.data?.results ?? []).filter((s) => s.is_active || String(s.id) === form.status);
  const sources = sourcesQ.data?.results ?? [];
  const ownerOptions = useMemo(
    () => (ownersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name })),
    [ownersQ.data],
  );

  // A new one starts at the first stage, with the person adding it as its owner.
  const firstStage = stages[0] ? String(stages[0].id) : "";
  const me = user && ownerOptions.some((o) => o.value === String(user.id)) ? String(user.id) : "";
  useEffect(() => {
    if (editing || (!firstStage && !me)) return;
    setForm((f) =>
      (f.status || !firstStage) && (f.assigned_counselor || !me)
        ? f
        : { ...f, status: f.status || firstStage, assigned_counselor: f.assigned_counselor || me },
    );
  }, [editing, firstStage, me]);

  // The same phone or a name like this one, already here.
  const phoneQ = usePhoneMatch(form.phone, lead?.id);
  const secondQ = usePhoneMatch(form.secondary_phone, lead?.id);
  const nameQ = useNameMatch(form.full_name, lead?.id);
  const [refused, setRefused] = useState<ApiPhoneMatch[]>([]);
  const phoneMatches = useMemo(() => {
    const byId = new Map<number, ApiPhoneMatch>();
    for (const m of [...(phoneQ.data ?? []), ...(secondQ.data ?? []), ...refused]) byId.set(m.id, m);
    return [...byId.values()];
  }, [phoneQ.data, secondQ.data, refused]);
  const nameMatches = (nameQ.data ?? []).filter((m) => !phoneMatches.some((p) => p.id === m.id));

  const save = useMutation({
    mutationFn: async (allowDuplicatePhone: boolean) => {
      const body = payloadOf(form);
      if (editing) return leadsService.update(lead.id, body);
      const created = await leadsService.create(allowDuplicatePhone ? { ...body, allow_duplicate_phone: true } : body);
      if (contact.name.trim()) {
        await contactsService
          .add(created.id, {
            name: contact.name.trim(),
            designation: contact.designation.trim(),
            phone: contact.phone.trim(),
            email: contact.email.trim(),
            no_email: false,
            notes: "",
          })
          .catch((e) => toast.error(apiErrorMessage(e, "The contact person was not saved")));
      }
      return created;
    },
    onSuccess: (saved) => {
      toast.success(editing ? "Organization saved" : "Organization added", { description: saved.full_name });
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      onClose();
      if (!editing) navigate(`/leads/${saved.id}`);
    },
    onError: (e) => {
      const matches = phoneMatchOf(e);
      if (matches) {
        setRefused(matches);
        return;
      }
      toast.error(apiErrorMessage(e, "Could not save the organization"));
    },
  });

  function submit(allowDuplicatePhone = false) {
    const e: Record<string, string> = {};
    if (!form.full_name.trim()) e.full_name = "Enter the organization's name.";
    if (form.email.trim() && !isEmail(form.email)) e.email = "Enter a valid email.";
    if (contact.email.trim() && !isEmail(contact.email)) e.contact_email = "Enter a valid email.";
    setErrors(e);
    if (Object.values(e).some(Boolean)) return;
    save.mutate(allowDuplicatePhone);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{editing ? "Edit organization" : "New organization"}</DialogTitle>
      </DialogHeader>
      <form
        id="organization-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="org-name" required>
            Organization
          </Label>
          <Input
            id="org-name"
            value={form.full_name}
            aria-invalid={!!errors.full_name}
            onChange={(e) => set("full_name", e.target.value)}
            placeholder="Name"
            autoFocus
          />
          {errors.full_name && <p className="text-destructive text-xs">{errors.full_name}</p>}
        </div>
        {sectors.length > 0 && (
          <div className="grid gap-2 sm:col-span-2">
            <Label>Sector</Label>
            <div className="flex flex-wrap gap-1.5">
              {sectors.map((s) => (
                <Chip
                  key={s.id}
                  active={form.sector === String(s.id)}
                  onClick={() => set("sector", form.sector === String(s.id) ? "" : String(s.id))}
                >
                  {s.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2">
          <Label htmlFor="org-phone">Phone</Label>
          <Input
            id="org-phone"
            value={form.phone}
            inputMode="tel"
            placeholder="01-5970316"
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => {
              set("phone", cleanPhoneInput(e.target.value));
              setRefused([]);
            }}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="org-phone-2">Second phone</Label>
          <Input
            id="org-phone-2"
            value={form.secondary_phone}
            inputMode="tel"
            placeholder="Optional"
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => {
              set("secondary_phone", cleanPhoneInput(e.target.value));
              setRefused([]);
            }}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="org-email">Email</Label>
          <Input
            id="org-email"
            type="email"
            value={form.email}
            aria-invalid={!!errors.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="info@example.com"
          />
          {errors.email && <p className="text-destructive text-xs">{errors.email}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="org-website">Website</Label>
          <Input
            id="org-website"
            value={form.website}
            onChange={(e) => set("website", e.target.value)}
            placeholder="example.com"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="org-address">Location</Label>
          <Input
            id="org-address"
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
            placeholder="Shankhamul, Kathmandu"
          />
        </div>
        {stages.length > 0 && (
          <div className="grid gap-2 sm:col-span-2">
            <Label>Stage</Label>
            <div className="flex flex-wrap gap-1.5">
              {stages.map((s) => (
                <Chip key={s.id} active={form.status === String(s.id)} onClick={() => set("status", String(s.id))}>
                  <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.name}
                </Chip>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-2">
          <Label>Owner</Label>
          <Combobox
            value={form.assigned_counselor}
            onChange={(v) => set("assigned_counselor", v)}
            options={ownerOptions}
            placeholder="No one"
            searchPlaceholder="Search people…"
            emptyText="No one found."
            onSearchChange={setOwnerSearch}
            loading={ownersQ.isFetching}
            selectedLabel={lead?.assigned_counselor_name ?? undefined}
          />
        </div>
        {sources.length > 0 && (
          <div className="grid gap-2">
            <Label>Source</Label>
            <Combobox
              value={form.source}
              onChange={(v) => set("source", v)}
              options={sources.map((s) => ({ value: String(s.id), label: s.name }))}
              placeholder="Select source"
              searchPlaceholder="Search sources…"
              emptyText="No sources found."
            />
          </div>
        )}
        {!editing && (
          <fieldset className="grid gap-3 rounded-xl border p-3 sm:col-span-2 sm:grid-cols-2">
            <legend className="px-1 text-sm font-medium">Contact person</legend>
            <Input
              aria-label="Contact name"
              value={contact.name}
              onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))}
              placeholder="Name"
            />
            <Input
              aria-label="Designation"
              value={contact.designation}
              onChange={(e) => setContact((c) => ({ ...c, designation: e.target.value }))}
              placeholder="Designation"
            />
            <Input
              aria-label="Contact phone"
              value={contact.phone}
              inputMode="tel"
              onBeforeInput={blockNonPhoneInput}
              onChange={(e) => setContact((c) => ({ ...c, phone: cleanPhoneInput(e.target.value) }))}
              placeholder="Phone"
            />
            <div className="grid gap-1">
              <Input
                aria-label="Contact email"
                type="email"
                value={contact.email}
                aria-invalid={!!errors.contact_email}
                onChange={(e) => {
                  setContact((c) => ({ ...c, email: e.target.value }));
                  setErrors((er) => ({ ...er, contact_email: "" }));
                }}
                placeholder="Email"
              />
              {errors.contact_email && <p className="text-destructive text-xs">{errors.contact_email}</p>}
            </div>
          </fieldset>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="org-notes">Notes</Label>
          <Textarea id="org-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
      </form>
      {(phoneMatches.length > 0 || nameMatches.length > 0) && (
        <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="text-sm font-semibold">Already added</p>
          {[...phoneMatches.map((m) => ({ m, why: "Same phone" })), ...nameMatches.map((m) => ({ m, why: "Similar name" }))].map(
            ({ m, why }) => (
              <div key={m.id} className="bg-card flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.full_name || m.reference_number}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {[why, m.phone, m.status_name, m.counselor_name].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <Button size="sm" variant="ghost" asChild>
                  <Link to={`/leads/${m.id}`} onClick={onClose}>
                    Open
                  </Link>
                </Button>
              </div>
            ),
          )}
        </div>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        {!editing && phoneMatches.length > 0 ? (
          <Button type="button" variant="brand" loading={save.isPending} disabled={save.isPending} onClick={() => submit(true)}>
            Save anyway
          </Button>
        ) : (
          <Button type="submit" form="organization-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
            {editing ? "Save" : "Add organization"}
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
