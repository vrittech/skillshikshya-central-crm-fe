import { ArrowLeft, ChevronDown, Plus } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MultiCombobox } from "@/components/ui/multi-combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LeadPresence } from "@/components/live/presence";
import { Segmented } from "@/components/segmented";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useCourseBatches } from "@/hooks/use-batches";
import { batchOption } from "@/lib/seats";
import { formatDate } from "@/lib/leads-format";
import { JOIN_LABEL, JOIN_TYPES } from "@/lib/join-type";
import { otjBatchesService } from "@/services/otj.service";
import { useShowLead } from "@/lib/live/presence";
import { EDUCATION_LEVELS, LEARNING_MODES, SHIFTS } from "@/data/lead-lookups";
import { useCourses } from "@/hooks/use-courses";
import { useCities, useProvinces } from "@/hooks/use-locations";
import {
  campaignHooks,
  sourceHooks,
  useCampaigns,
  useLeadPriorities,
  useLeadSources,
  useLeadStatuses,
} from "@/hooks/use-lead-config";
import { useCreateLead, useLead, usePhoneMatch, useUpdateLead } from "@/hooks/use-leads";
import { useCounselors } from "@/hooks/use-users";
import { leadsService } from "@/services/leads.service";
import { blockNonPhoneInput, cleanPhoneInput } from "@/lib/phone";
import { phoneMatchOf } from "@/lib/phone-match";
import { cn } from "@/lib/utils";
import { physicalCounsellingService } from "@/services/physical-counselling.service";
import { PhysicalCounsellingDialog } from "@/pages/physical-counselling/counselling-dialog";
import type { ApiPhoneMatch } from "@/types/leads-api";
import type { CounsellingRemarksBody, CounsellingSession } from "@/types/physical-counselling";
import { ExistingLeadButtons, PhoneMatchBox, useExistingLead } from "./components/phone-match";
import {
  EMPTY_LEAD_FORM as EMPTY,
  hasContact,
  leadPayloadOf,
  type LeadFormState as FormState,
  type NewLeadState,
} from "./lead-form-state";

interface Option {
  value: string;
  label: string;
}

/**
 * One labelled form field.
 *
 * Almost everything on a lead may be left empty, so the label says "Optional"
 * unless the field is `required` or carries its own `tag` (the name / username
 * / phone trio, where one of the three is needed).
 */
function Field({
  label,
  required,
  tag,
  optional = true,
  helper,
  children,
}: {
  label: string;
  required?: boolean;
  /** Replaces the "Optional" tag — e.g. "One of these three". */
  tag?: string;
  /** false hides the tag for a field that is neither required nor plainly optional. */
  optional?: boolean;
  helper?: string;
  children: React.ReactNode;
}) {
  const note = required ? null : (tag ?? (optional ? "Optional" : null));
  return (
    <div className="grid gap-1.5">
      <Label className="gap-1.5">
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
        {note && (
          <span className="text-muted-foreground text-[11px] font-normal tracking-normal">
            {note}
          </span>
        )}
      </Label>
      {children}
      {helper && <p className="text-muted-foreground text-xs">{helper}</p>}
    </div>
  );
}

type SectionKey = "basic" | "course" | "classification" | "address" | "details" | "notes";
const SECTION_KEYS: SectionKey[] = ["basic", "course", "classification", "address", "details", "notes"];

/** A form section that opens and closes; closed, it shows what is filled in. */
function Section({
  title,
  summary,
  open,
  onToggle,
  single,
  children,
}: {
  title: string;
  summary?: string;
  open: boolean;
  onToggle: () => void;
  /** One column instead of two. */
  single?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-0 py-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span className="min-w-0">
          <span className="block text-base font-semibold">{title}</span>
          {!open && summary && <span className="text-muted-foreground block truncate text-sm">{summary}</span>}
        </span>
        <ChevronDown
          className={cn("text-muted-foreground size-5 shrink-0 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <CardContent
          className={cn(
            "animate-in fade-in-0 slide-in-from-top-2 ease-smooth grid gap-4 border-t pt-4 pb-5 duration-300",
            !single && "sm:grid-cols-2",
          )}
        >
          {children}
        </CardContent>
      )}
    </Card>
  );
}

/** The filled-in values, for a closed section. */
function summaryOf(values: (string | null | undefined | false)[]): string {
  return values.filter(Boolean).join(" · ");
}

function labelOf(options: readonly { value: string; label: string }[], value: string): string {
  return options.find((o) => o.value === value)?.label ?? "";
}

function OptSelect({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  options: Option[];
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** One name-only dialog reused for quick-creating source / campaign. */
function QuickCreateDialog({
  open,
  title,
  pending,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  pending: boolean;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  useEffect(() => {
    if (!open) setName("");
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Create it without leaving the form.</DialogDescription>
        </DialogHeader>
        <Field label="Name" required>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button loading={pending} variant="brand" onClick={() => onSubmit(name)} disabled={pending}>
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function LeadFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const editing = !!id;

  const { lead: existing } = useLead(id);
  useShowLead(editing ? id : null);

  // Online counseling and the New lead dialog open this form filled in.
  const { prefill, prefillLabels, prefillRemarks } = (useLocation().state as NewLeadState | null) ?? {};
  const [form, setForm] = useState<FormState>(() => (editing ? EMPTY : { ...EMPTY, ...prefill }));
  // Visited office on asks for the physical counselling remarks; they are saved
  // once the lead is (that turns Visited office on), then "What's next?".
  const [remarks, setRemarks] = useState<CounsellingRemarksBody | null>(editing ? null : (prefillRemarks ?? null));
  const [askRemarks, setAskRemarks] = useState(false);
  const [savingRemarks, setSavingRemarks] = useState(false);
  const [counselled, setCounselled] = useState<{ session: CounsellingSession; target: number } | null>(null);
  const [seeded, setSeeded] = useState(!editing);
  // Name, username and phone are each optional, but one is needed.
  const [missingContact, setMissingContact] = useState(false);
  const showMissing = missingContact && !hasContact(form);
  const [openSections, setOpenSections] = useState<Set<SectionKey>>(() => new Set(["basic"]));
  const allOpen = openSections.size === SECTION_KEYS.length;
  const toggleSection = (key: SectionKey) =>
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const section = (key: SectionKey) => ({ open: openSections.has(key), onToggle: () => toggleSection(key) });

  // Sticky labels for the searchable comboboxes, so the picked item still shows
  // in the trigger even when it falls outside the current server-search page.
  const [labels, setLabels] = useState({
    counselor: "",
    course: editing ? "" : (prefillLabels?.course ?? ""),
    campaign: "",
    province: "",
    city: "",
    source: editing ? "" : (prefillLabels?.source ?? ""),
    status: "",
    priority: "",
  });
  // Which lookup's quick-create dialog is open (name-based lookups only).
  const [createLookup, setCreateLookup] = useState<null | "source" | "campaign">(null);
  // id → name for the additional-courses chips (survives server-search paging).
  const [courseLabels, setCourseLabels] = useState<Record<string, string>>({});

  // Debounced server-side search text for the large lookups (Combobox debounces).
  const [counselorSearch, setCounselorSearch] = useState("");
  const [courseSearch, setCourseSearch] = useState("");
  const [provinceSearch, setProvinceSearch] = useState("");
  const [citySearch, setCitySearch] = useState("");

  const provinceId = form.province ? Number(form.province) : undefined;

  const statusesQ = useLeadStatuses();
  const sourcesQ = useLeadSources();
  const prioritiesQ = useLeadPriorities();
  const campaignsQ = useCampaigns();
  const coursesQ = useCourses(1, 100, courseSearch);
  const usersQ = useCounselors(counselorSearch);
  const provincesQ = useProvinces(provinceSearch);
  const citiesQ = useCities(provinceId, citySearch);

  const opts = useMemo(() => {
    return {
      sources: (sourcesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      statuses: (statusesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      priorities: (prioritiesQ.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })),
      campaigns: (campaignsQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
      courses: (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
      counselors: (usersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name })),
      provinces: (provincesQ.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })),
      cities: (citiesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
    };
  }, [sourcesQ.data, statusesQ.data, prioritiesQ.data, campaignsQ.data, coursesQ.data, usersQ.data, provincesQ.data, citiesQ.data]);

  // The existing lead loads async on the API path — populate the form once it arrives.
  useEffect(() => {
    if (seeded || !existing) return;
    setForm({
      ...EMPTY,
      full_name: existing.name,
      username: existing.username ?? "",
      phone: existing.primaryPhone ?? "",
      secondary_phone: existing.secondaryPhone ?? "",
      email: existing.email ?? "",
      address: existing.address ?? "",
      notes: existing.generalNotes ?? "",
      expected_revenue: existing.expectedRevenue != null ? String(existing.expectedRevenue) : "",
      source: existing.sourceId != null ? String(existing.sourceId) : "",
      campaign: existing.campaignId != null ? String(existing.campaignId) : "",
      status: existing.statusId != null ? String(existing.statusId) : "",
      priority: existing.priorityId != null ? String(existing.priorityId) : "",
      assigned_counselor: existing.assignedTo ?? "",
      primary_course: existing.primaryCourseId != null ? String(existing.primaryCourseId) : "",
      additional_courses: existing.courseInterests.filter((c) => !c.isPrimary).map((c) => c.courseId),
      province: existing.provinceId != null ? String(existing.provinceId) : "",
      city: existing.cityId != null ? String(existing.cityId) : "",
      landmark: existing.landmark ?? "",
      heard_from: existing.heardFrom ?? "",
      visited_office: existing.visitedOffice ?? false,
      cd_learning_mode: existing.customData.preferredLearningMode ?? "",
      cd_shift: existing.customData.preferredShift ?? "",
      cd_has_laptop:
        existing.customData.hasLaptop == null ? "" : existing.customData.hasLaptop ? "yes" : "no",
      cd_education: existing.customData.educationLevel ?? "",
      cd_institution: existing.customData.institutionName ?? "",
      join_type: existing.joinType ?? "normal",
      preferred_batch: existing.preferredBatchId != null ? String(existing.preferredBatchId) : "",
    });
    setLabels({
      counselor: existing.assignedToName ?? "",
      course:
        existing.courseInterests.find((c) => c.isPrimary)?.courseName ??
        existing.courseInterests[0]?.courseName ??
        "",
      campaign: existing.campaign ?? "",
      province: existing.provinceName ?? "",
      city: existing.cityName ?? "",
      source: existing.sourceName ?? "",
      status: existing.statusName ?? "",
      priority: existing.priorityName ?? "",
    });
    setCourseLabels(
      Object.fromEntries(existing.courseInterests.map((c) => [c.courseId, c.courseName])),
    );
    setSeeded(true);
  }, [existing, seeded]);

  const set = <K extends keyof FormState>(key: K, v: FormState[K]) => setForm((f) => ({ ...f, [key]: v }));

  // Combobox pickers — capture the chosen label.
  const onPickCounselor = (v: string) => {
    set("assigned_counselor", v);
    setLabels((l) => ({ ...l, counselor: opts.counselors.find((o) => o.value === v)?.label ?? l.counselor }));
  };
  const onPickCourse = (v: string) => {
    // A JRP batch belongs to the course: a new course clears it.
    setForm((f) => ({ ...f, primary_course: v, preferred_batch: v === f.primary_course ? f.preferred_batch : "" }));
    setBatchError(null);
    setLabels((l) => ({ ...l, course: opts.courses.find((o) => o.value === v)?.label ?? l.course }));
  };
  const onChangeAdditionalCourses = (vals: string[]) => {
    set("additional_courses", vals);
    setCourseLabels((m) => {
      const next = { ...m };
      for (const v of vals) if (!next[v]) next[v] = opts.courses.find((o) => o.value === v)?.label ?? v;
      return next;
    });
  };

  /**
   * Sync the lead's non-primary course interests to `additional_courses`.
   * `primary_course` is set on the lead itself; extras live in the nested
   * collection (the lead payload can't carry an array), so add/remove the diff.
   */
  async function syncAdditionalCourses(leadApiId: number) {
    const primary = form.primary_course ? Number(form.primary_course) : null;
    const desired = form.additional_courses
      .map(Number)
      .filter((c) => Number.isFinite(c) && c !== primary);
    let existingNonPrimary: { id: number; course: number }[] = [];
    try {
      const res = await leadsService.courseInterests(leadApiId);
      // Enquiries without a course are left alone.
      existingNonPrimary = res.results.flatMap((r) =>
        !r.is_primary && r.course != null ? [{ id: r.id, course: r.course }] : [],
      );
    } catch {
      /* best effort — leave as empty and only add */
    }
    const existingIds = new Set(existingNonPrimary.map((r) => r.course));
    const toAdd = desired.filter((c) => !existingIds.has(c));
    const toRemove = existingNonPrimary.filter((r) => !desired.includes(r.course));
    if (!toAdd.length && !toRemove.length) return;
    const results = await Promise.allSettled([
      ...toAdd.map((course) =>
        leadsService.addCourseInterest(leadApiId, { course, is_primary: false, interest_level: "medium" }),
      ),
      ...toRemove.map((r) => leadsService.removeCourseInterest(leadApiId, r.id)),
    ]);
    for (const r of results) {
      if (r.status === "rejected") toast.error(apiErrorMessage(r.reason, "Course not updated"));
    }
  }
  const onPickCampaign = (v: string) => {
    set("campaign", v);
    setLabels((l) => ({ ...l, campaign: opts.campaigns.find((o) => o.value === v)?.label ?? l.campaign }));
  };
  const onPickSource = (v: string) => {
    set("source", v);
    setLabels((l) => ({ ...l, source: opts.sources.find((o) => o.value === v)?.label ?? l.source }));
  };
  const onPickStatus = (v: string) => {
    set("status", v);
    setLabels((l) => ({ ...l, status: opts.statuses.find((o) => o.value === v)?.label ?? l.status }));
  };
  const onPickPriority = (v: string) => {
    set("priority", v);
    setLabels((l) => ({ ...l, priority: opts.priorities.find((o) => o.value === v)?.label ?? l.priority }));
  };

  // Inline create for the name-based lookups — reuses one quick-create dialog.
  const createSource = sourceHooks.useCreate();
  const createCampaign = campaignHooks.useCreate();
  const createBusy = createSource.isPending || createCampaign.isPending;

  const submitCreateLookup = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Name is required.");
      return;
    }
    if (createLookup === "source") {
      createSource.mutate(
        { name: trimmed, is_active: true, is_protected: false },
        {
          onSuccess: (s) => {
            set("source", String(s.id));
            setLabels((l) => ({ ...l, source: s.name }));
            setCreateLookup(null);
          },
        },
      );
    } else if (createLookup === "campaign") {
      createCampaign.mutate(
        { name: trimmed, source: null, is_active: true },
        {
          onSuccess: (c) => {
            set("campaign", String(c.id));
            setLabels((l) => ({ ...l, campaign: c.name }));
            setCreateLookup(null);
          },
        },
      );
    }
  };

  const createFooter = (kind: "source" | "campaign", label: string) => (
    <button
      type="button"
      onClick={() => setCreateLookup(kind)}
      className="text-brand hover:bg-accent flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm font-medium"
    >
      <Plus className="size-4" /> Create {label}
    </button>
  );
  const onPickProvince = (v: string) => {
    const changed = v !== form.province;
    setForm((f) => ({ ...f, province: v, city: changed ? "" : f.city }));
    setLabels((l) => ({
      ...l,
      province: opts.provinces.find((o) => o.value === v)?.label ?? l.province,
      city: changed ? "" : l.city,
    }));
  };
  const onPickCity = (v: string) => {
    set("city", v);
    setLabels((l) => ({ ...l, city: opts.cities.find((o) => o.value === v)?.label ?? l.city }));
  };

  const createLead = useCreateLead();
  const updateLead = useUpdateLead();
  const [addingToOtj, setAddingToOtj] = useState(false);
  const saving = createLead.isPending || updateLead.isPending || addingToOtj || savingRemarks;

  const qc = useQueryClient();
  /** Saves the remarks kept with Visited office on; the session, or null. */
  async function saveRemarks(leadApiId: number): Promise<CounsellingSession | null> {
    if (!remarks) return null;
    setSavingRemarks(true);
    try {
      const session = await physicalCounsellingService.add(leadApiId, remarks);
      toast.success("Physical counselling saved");
      for (const key of ["physical-counselling", "lead", "leads"]) void qc.invalidateQueries({ queryKey: [key] });
      return session;
    } catch (e) {
      toast.error(apiErrorMessage(e, "Lead saved, but not the counselling remarks"));
      return null;
    } finally {
      setSavingRemarks(false);
    }
  }

  // OTJ: the lead can be put in a partner's OTJ batch here, unless it is in one already.
  const { can } = useRole();
  const inOtjBatch = !!existing?.otj?.length;
  const offerOtjBatch = form.join_type === "otj" && !inOtjBatch && can("otj.members.add");
  const otjBatchesQ = useQuery({
    queryKey: ["otj", "batches", "options"],
    queryFn: () => otjBatchesService.list({ page_size: 100 }),
    enabled: offerOtjBatch,
    staleTime: 60_000,
  });
  const otjBatchOptions = (otjBatchesQ.data?.results ?? [])
    .filter((b) => b.status !== "closed")
    .map((b) => ({ value: String(b.id), label: `${b.partner_name} · ${b.name}` }));

  // JRP: the course batch they'll sit in, picked now and pre-selected when they enroll.
  const { hasPerm } = useAuth();
  const canSeeBatches = hasPerm("course.view_coursebatch");
  const offerJrpBatch = form.join_type === "jrp" && !!form.primary_course && canSeeBatches;
  const jrpBatchesQ = useCourseBatches(
    { course: Number(form.primary_course), page_size: 100, status: ["upcoming", "running"], ordering: "start_date" },
    offerJrpBatch,
  );
  const jrpBatchOptions = (jrpBatchesQ.isPlaceholderData ? [] : (jrpBatchesQ.data?.results ?? [])).map((b) => ({
    value: String(b.id),
    label: [batchOption(b), b.start_date ? `starts ${formatDate(b.start_date)}` : null].filter(Boolean).join(" · "),
  }));
  const [batchError, setBatchError] = useState<string | null>(null);

  // Leads with the same phone number.
  const phoneQ = usePhoneMatch(form.phone, editing ? existing?.apiId : undefined);
  const secondPhoneQ = usePhoneMatch(form.secondary_phone, editing ? existing?.apiId : undefined);
  const [refusedMatches, setRefusedMatches] = useState<ApiPhoneMatch[]>([]);
  useEffect(() => setRefusedMatches([]), [form.phone, form.secondary_phone]);
  const phoneMatches = useMemo(() => {
    const byId = new Map<number, ApiPhoneMatch>();
    for (const m of [...(phoneQ.data ?? []), ...(secondPhoneQ.data ?? []), ...refusedMatches]) {
      byId.set(m.id, m);
    }
    return [...byId.values()];
  }, [phoneQ.data, secondPhoneQ.data, refusedMatches]);
  const pickedCourses = useMemo(
    () =>
      [...new Set([form.primary_course, ...form.additional_courses].filter(Boolean))]
        .map((v) => ({ id: Number(v), label: v === form.primary_course ? labels.course : (courseLabels[v] ?? v) }))
        .filter((c) => Number.isFinite(c.id)),
    [form.primary_course, form.additional_courses, labels.course, courseLabels],
  );
  // Already a lead: the form goes on that lead instead (new enquiries, the typed details).
  const existingLead = useExistingLead({
    matches: editing ? [] : phoneMatches,
    typed: form,
    courses: pickedCourses,
    source: form.source ? Number(form.source) : null,
    onDone: async (leadId) => {
      const session = await saveRemarks(leadId);
      if (session) setCounselled({ session, target: leadId });
      else navigate(`/leads/${leadId}`);
    },
  });

  function save(allowDuplicatePhone = false) {
    if (!hasContact(form)) {
      setMissingContact(true);
      setOpenSections((prev) => new Set(prev).add("basic"));
      toast.error("Add a name, username or phone number.");
      return;
    }

    const payload = leadPayloadOf(form);
    // Without the batches right the select is hidden: leave the kept batch alone
    // (the server clears it by itself when Joins as or the course changes).
    // An unchanged batch isn't sent either: one that has closed since would refuse the save.
    const keptBatch = editing && form.preferred_batch === String(existing?.preferredBatchId ?? "");
    if (!canSeeBatches || keptBatch) delete payload.preferred_batch;
    setBatchError(null);
    const showBatchError = (e: unknown) => {
      const msg = fieldErrorsOf(e).preferred_batch;
      if (msg) {
        setBatchError(msg);
        setOpenSections((prev) => new Set(prev).add("course"));
      }
    };
    // The remarks turn Visited office on themselves: an edit doesn't also change it.
    if (editing && remarks) payload.visited_office = existing?.visitedOffice ?? false;

    const done = (targetId?: number | string) => navigate(targetId ? `/leads/${targetId}` : "/leads");
    // Additional courses live in the nested collection — sync them, then navigate.
    // OTJ: add the lead to the picked OTJ batch once it is saved.
    const addToOtj = async (leadApiId: number) => {
      if (!offerOtjBatch || !form.otj_batch) return;
      setAddingToOtj(true);
      try {
        const member = await otjBatchesService.addMember(Number(form.otj_batch), { lead: leadApiId });
        toast.success(`Added to ${member.partner_name} · ${member.otj_batch_name}`);
      } catch (e) {
        toast.error(apiErrorMessage(e, "Saved, but not added to the OTJ batch"));
      } finally {
        setAddingToOtj(false);
      }
    };
    const syncThenDone = (leadApiId?: number, target?: number | string) => {
      if (leadApiId != null) {
        void Promise.allSettled([syncAdditionalCourses(leadApiId), addToOtj(leadApiId), saveRemarks(leadApiId)]).then(
          ([, , counselling]) => {
            const session = counselling.status === "fulfilled" ? counselling.value : null;
            // "What's next?" for the session first; closing it goes on to the lead.
            if (session) setCounselled({ session, target: leadApiId });
            else done(target);
          },
        );
      } else done(target);
    };

    if (editing) {
      if (existing?.apiId == null) return;
      updateLead.mutate(
        { id: existing.apiId, payload },
        { onSuccess: () => syncThenDone(existing.apiId, existing.apiId), onError: showBatchError },
      );
    } else {
      createLead.mutate(
        allowDuplicatePhone ? { ...payload, allow_duplicate_phone: true } : payload,
        {
          onSuccess: (lead) => syncThenDone(lead?.id, lead?.id),
          onError: (e) => {
            showBatchError(e);
            const matches = phoneMatchOf(e);
            if (!matches) return;
            setRefusedMatches(matches);
            toast.error("A lead with this phone number already exists.");
          },
        },
      );
    }
  }

  const title = editing ? `Edit ${existing?.fullName ?? "lead"}` : "New lead";

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-24">
      <Link
        to={editing ? `/leads/${id}` : "/leads"}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> {editing ? "Back to lead" : "Back to leads"}
      </Link>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">{title}</h1>
          {editing && id && <LeadPresence leadId={id} />}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpenSections(allOpen ? new Set() : new Set(SECTION_KEYS))}
        >
          <ChevronDown className={cn("transition-transform", allOpen && "rotate-180")} />
          {allOpen ? "Collapse all" : "Expand all"}
        </Button>
      </div>

      <Section
        title="Basic information"
        summary={summaryOf([
          form.visited_office && "Visited office",
          form.full_name.trim() || form.username.trim(),
          form.phone.trim(),
          form.email.trim(),
        ])}
        {...section("basic")}
      >
        <div className="flex items-center justify-between gap-3 rounded-xl border p-3 sm:col-span-2">
          <Label htmlFor="lead-visited-office">Visited office</Label>
          <Switch
            id="lead-visited-office"
            checked={form.visited_office}
            onCheckedChange={(on) => {
              // Back on for a lead that already visited: nothing new to note.
              if (on && !(editing && existing?.visitedOffice)) {
                setAskRemarks(true);
                return;
              }
              set("visited_office", on);
              setRemarks(null);
            }}
          />
        </div>
        {remarks && (
          <p className="text-muted-foreground -mt-2 flex min-w-0 items-center gap-2 text-xs sm:col-span-2">
            <span className="min-w-0 flex-1 truncate" title={remarks.remarks}>
              Counselling remarks: {remarks.remarks}
            </span>
            <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setAskRemarks(true)}>
              Edit
            </Button>
          </p>
        )}
        <p className="text-muted-foreground -mb-1 text-xs sm:col-span-2">
          Give at least one of full name, username or phone. Everything marked{" "}
          <span className="font-medium">Optional</span> can be left empty.
        </p>
        <Field label="Full name" tag="One of these three">
          <Input
            value={form.full_name}
            aria-invalid={showMissing}
            onChange={(e) => set("full_name", e.target.value)}
            placeholder="Full name"
          />
        </Field>
        <Field label="Username" tag="One of these three">
          <Input
            value={form.username}
            aria-invalid={showMissing}
            onChange={(e) => set("username", e.target.value)}
            placeholder="Username"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <Field label="Primary phone" optional={false}>
          <Input
            value={form.phone}
            aria-invalid={showMissing}
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => set("phone", cleanPhoneInput(e.target.value))}
            placeholder="9812345678"
            inputMode="tel"
          />
        </Field>
        {showMissing && (
          <p className="text-destructive -mt-2 text-xs sm:col-span-2">Add a name, username or phone number.</p>
        )}
        <Field label="Secondary phone">
          <Input
            value={form.secondary_phone}
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => set("secondary_phone", cleanPhoneInput(e.target.value))}
            placeholder="Optional"
            inputMode="tel"
          />
        </Field>
        {phoneMatches.length > 0 && (
          <div className="sm:col-span-2">
            <PhoneMatchBox
              matches={phoneMatches}
              existing={editing ? undefined : existingLead}
              coursePicker={
                <Combobox
                  value={form.primary_course}
                  onChange={onPickCourse}
                  options={opts.courses}
                  placeholder="Select course"
                  searchPlaceholder="Search courses…"
                  emptyText="No courses found."
                  onSearchChange={setCourseSearch}
                  loading={coursesQ.isFetching}
                  selectedLabel={labels.course}
                />
              }
              actions={
                editing ? undefined : (
                  <ExistingLeadButtons existing={existingLead} saving={saving} onSaveNew={() => save(true)} />
                )
              }
            />
          </div>
        )}
        <Field label="Email address">
          <Input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="name@example.com" />
        </Field>
      </Section>
      <Section
        title="Course interest"
        summary={summaryOf([
          labels.course,
          form.additional_courses.length > 0 && `+${form.additional_courses.length} more`,
          form.join_type !== "normal" && JOIN_LABEL[form.join_type],
        ])}
        {...section("course")}
      >
        <div className="sm:col-span-2">
          <Field label="Primary course">
            <Combobox
              value={form.primary_course}
              onChange={onPickCourse}
              options={opts.courses}
              placeholder="Select course"
              searchPlaceholder="Search courses…"
              emptyText="No courses found."
              onSearchChange={setCourseSearch}
              loading={coursesQ.isFetching}
              selectedLabel={labels.course}
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field
            label="Joins as"
            optional={false}
            helper={
              form.join_type === "otj"
                ? inOtjBatch
                  ? `In ${existing?.otj?.[0]?.partner_name} · ${existing?.otj?.[0]?.otj_batch_name}. The partner pays.`
                  : "A partner college or company pays. Put them in the partner's OTJ batch."
                : JOIN_TYPES.find((j) => j.value === form.join_type)?.hint
            }
          >
            <Segmented
              label="Joins as"
              options={JOIN_TYPES.map((j) => ({ value: j.value, label: j.label }))}
              value={form.join_type}
              onChange={(v) => {
                // Only a JRP student picks a batch here.
                setForm((f) => ({ ...f, join_type: v, preferred_batch: v === "jrp" ? f.preferred_batch : "" }));
                setBatchError(null);
              }}
              className="w-fit"
            />
          </Field>
        </div>
        {offerJrpBatch && (
          <div className="sm:col-span-2">
            <Field label="Batch" helper="The JRP batch they'll join. It's picked for them when they enroll.">
              <Combobox
                value={form.preferred_batch}
                onChange={(v) => {
                  set("preferred_batch", v);
                  setBatchError(null);
                }}
                options={jrpBatchOptions}
                placeholder={jrpBatchesQ.isLoading ? "Loading batches…" : "Select batch"}
                searchPlaceholder="Search batches…"
                emptyText="No upcoming or running batches for this course."
                loading={jrpBatchesQ.isFetching}
                selectedLabel={
                  form.preferred_batch && form.preferred_batch === String(existing?.preferredBatchId ?? "")
                    ? (existing?.preferredBatchName ?? undefined)
                    : undefined
                }
              />
              {form.preferred_batch && (
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground w-fit text-xs underline-offset-2 hover:underline"
                  onClick={() => set("preferred_batch", "")}
                >
                  Clear batch
                </button>
              )}
              {batchError && <p className="text-destructive text-xs">{batchError}</p>}
            </Field>
          </div>
        )}
        {offerOtjBatch && (
          <div className="sm:col-span-2">
            <Field label="OTJ batch" helper="The partner's batch to add them to. You can also add them from the OTJ page.">
              <Combobox
                value={form.otj_batch}
                onChange={(v) => set("otj_batch", v)}
                options={otjBatchOptions}
                placeholder={otjBatchesQ.isLoading ? "Loading OTJ batches…" : "Select OTJ batch"}
                searchPlaceholder="Search OTJ batches…"
                emptyText="No open OTJ batches."
                loading={otjBatchesQ.isFetching}
              />
            </Field>
          </div>
        )}
        <div className="sm:col-span-2">
          <Field
            label="Other courses of interest"
            helper="Other courses the lead is considering."
          >
            <MultiCombobox
              values={form.additional_courses}
              onChange={onChangeAdditionalCourses}
              options={opts.courses.filter((o) => o.value !== form.primary_course)}
              placeholder="Add courses"
              searchPlaceholder="Search courses…"
              emptyText="No courses found."
              onSearchChange={setCourseSearch}
              loading={coursesQ.isFetching}
              selectedLabels={courseLabels}
            />
          </Field>
        </div>
      </Section>
      <Section
        title="Lead classification"
        summary={summaryOf([labels.source, labels.status, labels.priority, labels.counselor])}
        {...section("classification")}
      >
        <Field label="Lead source">
          <Combobox
            value={form.source}
            onChange={onPickSource}
            options={opts.sources}
            placeholder="Select source"
            searchPlaceholder="Search sources…"
            emptyText="No sources found."
            selectedLabel={labels.source}
            footer={createFooter("source", "source")}
          />
        </Field>
        <Field label="Campaign">
          <Combobox
            value={form.campaign}
            onChange={onPickCampaign}
            options={opts.campaigns}
            placeholder="Select campaign"
            searchPlaceholder="Search campaigns…"
            emptyText="No campaigns."
            selectedLabel={labels.campaign}
            footer={createFooter("campaign", "campaign")}
          />
        </Field>
        <Field label="Current status">
          <Combobox
            value={form.status}
            onChange={onPickStatus}
            options={opts.statuses}
            placeholder="Select status"
            searchPlaceholder="Search statuses…"
            emptyText="No statuses found."
            selectedLabel={labels.status}
          />
        </Field>
        <Field label="Priority">
          <Combobox
            value={form.priority}
            onChange={onPickPriority}
            options={opts.priorities}
            placeholder="Select priority"
            searchPlaceholder="Search priorities…"
            emptyText="No priorities found."
            selectedLabel={labels.priority}
          />
        </Field>
        <Field label="Expected Revenue (NPR)">
          <Input
            type="number"
            min={0}
            value={form.expected_revenue}
            onChange={(e) => set("expected_revenue", e.target.value)}
            placeholder="e.g. 30000"
          />
        </Field>
        <Field label="Heard from" helper="How the lead heard about us (free text).">
          <Input
            value={form.heard_from}
            onChange={(e) => set("heard_from", e.target.value)}
            placeholder="e.g. Google Ads, friend referral"
          />
        </Field>

        <Field label="Assigned counselor">
          <Combobox
            value={form.assigned_counselor}
            onChange={onPickCounselor}
            options={opts.counselors}
            placeholder="Select counselor"
            searchPlaceholder="Search counselors…"
            emptyText="No counselors found."
            onSearchChange={setCounselorSearch}
            loading={usersQ.isFetching}
            selectedLabel={labels.counselor}
          />
        </Field>
      </Section>
      <Section
        title="Address"
        summary={summaryOf([form.address.trim(), labels.city, labels.province, form.landmark.trim()])}
        {...section("address")}
      >
        <div className="sm:col-span-2">
          <Field label="Address">
            <Input value={form.address} onChange={(e) => set("address", e.target.value)} placeholder="Street, area, city" />
          </Field>
        </div>
        <Field label="Province">
          <Combobox
            value={form.province}
            onChange={onPickProvince}
            options={opts.provinces}
            placeholder="Select province"
            searchPlaceholder="Search provinces…"
            emptyText="No provinces found."
            onSearchChange={setProvinceSearch}
            loading={provincesQ.isFetching}
            selectedLabel={labels.province}
          />
        </Field>
        <Field label="City">
          <Combobox
            value={form.city}
            onChange={onPickCity}
            options={opts.cities}
            placeholder="Select city"
            searchPlaceholder="Search cities…"
            emptyText={form.province ? "No cities in this province." : "No cities found."}
            onSearchChange={setCitySearch}
            loading={citiesQ.isFetching}
            selectedLabel={labels.city}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Landmark">
            <Input value={form.landmark} onChange={(e) => set("landmark", e.target.value)} placeholder="Nearby landmark" />
          </Field>
        </div>
      </Section>
      <Section
        title="More details"
        summary={summaryOf([
          labelOf(LEARNING_MODES, form.cd_learning_mode),
          labelOf(SHIFTS, form.cd_shift),
          labelOf(EDUCATION_LEVELS, form.cd_education),
          form.cd_has_laptop === "yes" ? "Has laptop" : form.cd_has_laptop === "no" ? "No laptop" : "",
          form.cd_institution.trim(),
        ])}
        {...section("details")}
      >
        <Field label="Preferred learning mode">
          <OptSelect
            value={form.cd_learning_mode}
            onChange={(v) => set("cd_learning_mode", v)}
            placeholder="Select mode"
            options={LEARNING_MODES.map((m) => ({ value: m.value, label: m.label }))}
          />
        </Field>
        <Field label="Preferred shift">
          <OptSelect
            value={form.cd_shift}
            onChange={(v) => set("cd_shift", v)}
            placeholder="Select shift"
            options={SHIFTS.map((s) => ({ value: s.value, label: s.label }))}
          />
        </Field>
        <Field label="Education level">
          <OptSelect
            value={form.cd_education}
            onChange={(v) => set("cd_education", v)}
            placeholder="Select level"
            options={EDUCATION_LEVELS.map((e) => ({ value: e.value, label: e.label }))}
          />
        </Field>
        <Field label="Laptop available">
          <OptSelect
            value={form.cd_has_laptop}
            onChange={(v) => set("cd_has_laptop", v)}
            placeholder="Unknown"
            options={[
              { value: "yes", label: "Yes" },
              { value: "no", label: "No" },
            ]}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="College / Institution">
            <Input value={form.cd_institution} onChange={(e) => set("cd_institution", e.target.value)} />
          </Field>
        </div>
      </Section>
      <Section title="General notes" summary={form.notes.trim()} single {...section("notes")}>
        <Field label="Notes">
          <Textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Short summary note" />
        </Field>
      </Section>





      {/* Sticky action bar */}
      <div className="bg-background/90 fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-end gap-2 px-4 py-3 md:px-8">
          <Button variant="outline" onClick={() => navigate(editing ? `/leads/${id}` : "/leads")}>
            Cancel
          </Button>
          <Button variant="brand" onClick={() => save()} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save changes" : "Save lead"}
          </Button>
        </div>
      </div>

      <PhysicalCounsellingDialog
        open={askRemarks}
        draft={remarks}
        onDraft={(body) => {
          setRemarks(body);
          set("visited_office", true);
        }}
        onClose={() => setAskRemarks(false)}
      />
      <PhysicalCounsellingDialog
        open={!!counselled}
        session={counselled?.session}
        leadName={form.full_name.trim() || form.username.trim() || undefined}
        onClose={() => {
          if (counselled) navigate(`/leads/${counselled.target}`);
          setCounselled(null);
        }}
      />

      <QuickCreateDialog
        open={createLookup !== null}
        title={createLookup === "source" ? "New source" : "New campaign"}
        pending={createBusy}
        onSubmit={submitCreateLookup}
        onClose={() => setCreateLookup(null)}
      />
    </div>
  );
}
