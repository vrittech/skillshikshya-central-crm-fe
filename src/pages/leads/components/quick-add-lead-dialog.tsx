import { Maximize2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { SourceIcon } from "@/components/source-icon";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useCourses } from "@/hooks/use-courses";
import { useLeadSources } from "@/hooks/use-lead-config";
import { useCreateLead, usePhoneMatch } from "@/hooks/use-leads";
import { blockNonPhoneInput, cleanPhoneInput } from "@/lib/phone";
import { phoneMatchOf } from "@/lib/phone-match";
import { useRecentPicks } from "@/lib/recent-picks";
import type { ApiPhoneMatch } from "@/types/leads-api";
import {
  EMPTY_LEAD_FORM,
  hasContact,
  leadPayloadOf,
  type LeadFormState,
  type NewLeadState,
} from "../lead-form-state";
import { ExistingLeadButtons, PhoneMatchBox, useExistingLead } from "./phone-match";

type QuickFields = Pick<
  LeadFormState,
  "full_name" | "phone" | "username" | "email" | "primary_course" | "source" | "visited_office"
>;

/** Show every source as a chip when there are this many or fewer. */
const SOURCE_CHIPS_UP_TO = 10;
/** Course chips: the most picked courses. */
const COURSE_CHIPS = 3;

const EMPTY: QuickFields = {
  full_name: "",
  phone: "",
  username: "",
  email: "",
  primary_course: "",
  source: "",
  visited_office: false,
};

/**
 * A short New lead form: the contact, course and source. "Open full page"
 * carries what was typed to /leads/new for the rest.
 */
export function QuickAddLeadDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl" aria-describedby={undefined}>
        {/* Mounted only while open, so each New lead starts empty. */}
        <QuickAddLeadForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function QuickAddLeadForm({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [form, setForm] = useState<QuickFields>(EMPTY);
  const [labels, setLabels] = useState({ course: "", source: "" });
  const [missingContact, setMissingContact] = useState(false);
  const showMissing = missingContact && !hasContact(form);
  const set = <K extends keyof QuickFields>(key: K, v: QuickFields[K]) => setForm((f) => ({ ...f, [key]: v }));

  const [courseSearch, setCourseSearch] = useState("");
  const coursesQ = useCourses(1, 100, courseSearch);
  const sourcesQ = useLeadSources();
  const courseOptions = useMemo(
    () => (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
    [coursesQ.data],
  );
  const sourceOptions = useMemo(
    () => (sourcesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
    [sourcesQ.data],
  );
  const onPickCourse = (v: string, label?: string) => {
    set("primary_course", v);
    setLabels((l) => ({ ...l, course: label ?? courseOptions.find((o) => o.value === v)?.label ?? l.course }));
  };
  const onPickSource = (v: string, label?: string) => {
    set("source", v);
    setLabels((l) => ({ ...l, source: label ?? sourceOptions.find((o) => o.value === v)?.label ?? l.source }));
  };
  // Chips: the courses and sources picked most here; every source when there are only a few.
  const recentCourses = useRecentPicks("lead.course", COURSE_CHIPS);
  const recentSources = useRecentPicks("lead.source");
  // This workspace's courses, once the unsearched list holds all of them: a chip
  // for a course that isn't among them (removed, or another workspace's) is not offered.
  const [courseIds, setCourseIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    const data = coursesQ.data;
    if (courseSearch || coursesQ.isPlaceholderData || !data || data.results.length < data.count) return;
    setCourseIds(new Set(data.results.map((c) => String(c.id))));
  }, [coursesQ.data, coursesQ.isPlaceholderData, courseSearch]);
  const courseChips = recentCourses.picks.filter((p) => !courseIds || courseIds.has(p.value));
  const fewSources = sourceOptions.length > 0 && sourceOptions.length <= SOURCE_CHIPS_UP_TO;
  const sourceChips = fewSources
    ? sourceOptions
    : recentSources.picks.filter((p) => sourceOptions.length === 0 || sourceOptions.some((o) => o.value === p.value));

  // Leads with the same phone number.
  const phoneQ = usePhoneMatch(form.phone);
  const [refusedMatches, setRefusedMatches] = useState<ApiPhoneMatch[]>([]);
  const phoneMatches = useMemo(() => {
    const byId = new Map<number, ApiPhoneMatch>();
    for (const m of [...(phoneQ.data ?? []), ...refusedMatches]) byId.set(m.id, m);
    return [...byId.values()];
  }, [phoneQ.data, refusedMatches]);

  const createLead = useCreateLead();
  const saving = createLead.isPending;

  // Already a lead: the form goes on that lead instead (a new enquiry, the typed details).
  const existing = useExistingLead({
    matches: phoneMatches,
    typed: form,
    courses: form.primary_course ? [{ id: Number(form.primary_course), label: labels.course }] : [],
    source: form.source ? Number(form.source) : null,
    onDone: (leadId) => {
      if (form.primary_course) recentCourses.remember({ value: form.primary_course, label: labels.course });
      if (form.source) recentSources.remember({ value: form.source, label: labels.source });
      onClose();
      navigate(`/leads/${leadId}`);
    },
  });

  function save(allowDuplicatePhone = false) {
    if (!allowDuplicatePhone && phoneMatches.length > 0) {
      toast.error("A lead with this phone number already exists.");
      return;
    }
    if (!hasContact(form)) {
      setMissingContact(true);
      toast.error("Add a name, username or phone number.");
      return;
    }
    const payload = leadPayloadOf({ ...EMPTY_LEAD_FORM, ...form });
    createLead.mutate(allowDuplicatePhone ? { ...payload, allow_duplicate_phone: true } : payload, {
      onSuccess: () => {
        if (form.primary_course) recentCourses.remember({ value: form.primary_course, label: labels.course });
        if (form.source) recentSources.remember({ value: form.source, label: labels.source });
        onClose();
      },
      onError: (e) => {
        const matches = phoneMatchOf(e);
        if (!matches) return;
        setRefusedMatches(matches);
        toast.error("A lead with this phone number already exists.");
      },
    });
  }

  const coursePicker = (
    <Combobox
      value={form.primary_course}
      onChange={onPickCourse}
      options={courseOptions}
      placeholder="Select course"
      searchPlaceholder="Search courses…"
      emptyText="No courses found."
      onSearchChange={setCourseSearch}
      loading={coursesQ.isFetching}
      selectedLabel={labels.course}
    />
  );

  function openFullPage() {
    const state: NewLeadState = { prefill: form, prefillLabels: labels };
    onClose();
    navigate("/leads/new", { state });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>New lead</DialogTitle>
      </DialogHeader>
      <form
        id="quick-add-lead"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="quick-lead-name">Full name</Label>
          <Input
            id="quick-lead-name"
            value={form.full_name}
            aria-invalid={showMissing}
            onChange={(e) => set("full_name", e.target.value)}
            placeholder="Full name"
            autoFocus
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="quick-lead-phone">Phone</Label>
          <Input
            id="quick-lead-phone"
            value={form.phone}
            aria-invalid={showMissing}
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => {
              set("phone", cleanPhoneInput(e.target.value));
              setRefusedMatches([]);
            }}
            placeholder="9812345678"
            inputMode="tel"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="quick-lead-username">Username</Label>
          <Input
            id="quick-lead-username"
            value={form.username}
            aria-invalid={showMissing}
            onChange={(e) => set("username", e.target.value)}
            placeholder="Username"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="quick-lead-email">Email</Label>
          <Input
            id="quick-lead-email"
            type="email"
            value={form.email}
            onChange={(e) => set("email", e.target.value)}
            placeholder="name@example.com"
          />
        </div>
        {showMissing && (
          <p className="text-destructive -mt-2 text-xs sm:col-span-2">Add a name, username or phone number.</p>
        )}
        {/* One column: a long chip truncates instead of pushing into the next field. */}
        <div className="grid min-w-0 grid-cols-1 content-start gap-2">
          <Label>Course of interest</Label>
          {coursePicker}
          {courseChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {courseChips.map((p) => (
                <Chip
                  key={p.value}
                  active={form.primary_course === p.value}
                  onClick={() => onPickCourse(form.primary_course === p.value ? "" : p.value, p.label)}
                  title={p.label}
                >
                  <span className="truncate">{p.label}</span>
                </Chip>
              ))}
            </div>
          )}
        </div>
        <div className="grid min-w-0 grid-cols-1 content-start gap-2">
          <Label>Source</Label>
          {!fewSources && (
            <Combobox
              value={form.source}
              onChange={onPickSource}
              options={sourceOptions}
              placeholder="Select source"
              searchPlaceholder="Search sources…"
              emptyText="No sources found."
              selectedLabel={labels.source}
            />
          )}
          {sourceChips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {sourceChips.map((p) => (
                <Chip
                  key={p.value}
                  active={form.source === p.value}
                  onClick={() => onPickSource(form.source === p.value ? "" : p.value, p.label)}
                >
                  <SourceIcon name={p.label} /> <span className="truncate">{p.label}</span>
                </Chip>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border p-3 sm:col-span-2">
          <Label htmlFor="quick-lead-visited-office">Visited office</Label>
          <Switch
            id="quick-lead-visited-office"
            checked={form.visited_office}
            onCheckedChange={(on) => set("visited_office", on)}
          />
        </div>
      </form>
      {/* Outside the form: its buttons would submit it. */}
      {phoneMatches.length > 0 && (
        <PhoneMatchBox matches={phoneMatches} existing={existing} coursePicker={coursePicker} />
      )}
      <DialogFooter className="sm:justify-between">
        <Button type="button" variant="ghost" onClick={openFullPage}>
          <Maximize2 /> Open full page
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving || existing.running}>
            Cancel
          </Button>
          {phoneMatches.length > 0 ? (
            <ExistingLeadButtons existing={existing} saving={saving} onSaveNew={() => save(true)} />
          ) : (
            <Button type="submit" form="quick-add-lead" variant="brand" disabled={saving}>
              {saving ? "Saving…" : "Save lead"}
            </Button>
          )}
        </div>
      </DialogFooter>
    </>
  );
}
