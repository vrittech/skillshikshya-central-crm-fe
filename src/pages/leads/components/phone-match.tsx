import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { OPEN_STAGES } from "@/lib/enquiries";
import { cn } from "@/lib/utils";
import { leadsService } from "@/services/leads.service";
import type { ApiEnquiredAgain, ApiPhoneMatch, ApiPhoneMatchState } from "@/types/leads-api";
import { StagePill } from "./enquiries-panel";

/** What the New lead form has typed, for the fields it can put on a lead it found. */
export interface TypedLead {
  full_name: string;
  username: string;
  email: string;
  secondary_phone?: string;
  address?: string;
  landmark?: string;
  heard_from?: string;
  visited_office: boolean;
}

type TextField = "full_name" | "username" | "email" | "secondary_phone" | "address" | "landmark" | "heard_from";
type FieldKey = TextField | "visited_office";

const TEXT_FIELDS: { key: TextField; label: string }[] = [
  { key: "full_name", label: "Name" },
  { key: "username", label: "Username" },
  { key: "email", label: "Email" },
  { key: "secondary_phone", label: "Second phone" },
  { key: "address", label: "Address" },
  { key: "landmark", label: "Landmark" },
  { key: "heard_from", label: "Heard from" },
];

type BadgeVariant = "outline" | "destructive" | "warning" | "brand";

/** The lead's tab (or Student), and the tab it comes back from. */
const STATE: Record<ApiPhoneMatchState, { label: string; variant: BadgeVariant; from?: string }> = {
  new: { label: "New", variant: "outline" },
  responded: { label: "Responded", variant: "outline" },
  ledger: { label: "Ledger", variant: "outline" },
  dead: { label: "Dead lead", variant: "destructive", from: "Dead leads" },
  not_interested: { label: "Not interested", variant: "warning", from: "Not interested" },
  next_batch: { label: "Next batch", variant: "warning", from: "Next batch" },
  archived: { label: "Archived", variant: "warning", from: "Archive" },
  student: { label: "Student", variant: "brand" },
};

/** The same number however it was typed: digits only, without 977, the last 10. */
function phoneKey(raw: string | null | undefined) {
  let digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("977")) digits = digits.slice(3);
  return digits.slice(-10);
}

function nameOf(m: ApiPhoneMatch) {
  return m.full_name || m.username || m.phone || m.reference_number;
}

/** A field typed on the form that the lead has differently. */
interface Change {
  key: FieldKey;
  label: string;
  /** The lead's value now, "" when blank. */
  from: string;
  to: string;
  value: string | boolean;
  /** Fills a blank (or turns Visited office on): ticked unless unticked. */
  fills: boolean;
}

function changesOf(m: ApiPhoneMatch, typed: TypedLead): Change[] {
  const out: Change[] = [];
  for (const { key, label } of TEXT_FIELDS) {
    const to = (typed[key] ?? "").trim();
    if (!to) continue;
    const from = (m[key] ?? "").trim();
    const same =
      key === "email"
        ? from.toLowerCase() === to.toLowerCase()
        : key === "secondary_phone"
          ? [m.phone, m.secondary_phone].some((p) => phoneKey(p) === phoneKey(to))
          : from === to;
    if (!same) out.push({ key, label, from, to, value: to, fills: !from });
  }
  if (typed.visited_office && !m.visited_office) {
    out.push({ key: "visited_office", label: "Visited office", from: "No", to: "Yes", value: true, fills: true });
  }
  return out;
}

/** A course picked on the form, and the lead's open enquiry for it if there is one. */
interface CourseRow {
  id: number;
  label: string;
  /** The open enquiry's stage, when the lead already asks about this course. */
  openStage: string | null;
}

export type ExistingLead = ReturnType<typeof useExistingLead>;

/**
 * The New lead form, put on a lead that already has the typed phone number:
 * a new enquiry per picked course, the typed fields that differ, and bringing
 * back a lead that was set aside. Each is a tick; one save does all of it.
 */
export function useExistingLead({
  matches,
  typed,
  courses,
  source,
  onDone,
}: {
  matches: ApiPhoneMatch[];
  typed: TypedLead;
  /** The courses picked on the form: a new enquiry each. */
  courses: { id: number; label: string }[];
  /** The source picked on the form, for the new enquiries. */
  source: number | null;
  /** After saving (or Open lead): the lead to go to. */
  onDone: (leadId: number) => void;
}) {
  const { hasPerm } = useAuth();
  const canEdit = hasPerm("lead.change_lead");
  const canEnquire = hasPerm("lead.add_leadcourseinterest");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const selected = matches.find((m) => m.id === pickedId) ?? matches[0] ?? null;
  // Ticks set by hand, per lead and row; the rest keep their default.
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState("");

  const changes = selected && canEdit ? changesOf(selected, typed) : [];
  const courseRows: CourseRow[] =
    selected && canEnquire
      ? courses.map((c) => {
          const open = selected.enquiries.find((e) => e.course === c.id && OPEN_STAGES.includes(e.stage));
          return { ...c, openStage: open ? open.stage_display : null };
        })
      : [];
  const comesBackFrom = selected && canEdit ? STATE[selected.state]?.from : undefined;

  const ticked = (row: string, fallback: boolean) => (selected ? (ticks[`${selected.id}:${row}`] ?? fallback) : false);
  const setTicked = (row: string, on: boolean) => {
    if (selected) setTicks((t) => ({ ...t, [`${selected.id}:${row}`]: on }));
  };

  const pickedChanges = changes.filter((c) => ticked(c.key, c.fills));
  const pickedCourses = courseRows.filter((c) => !c.openStage && ticked(`course:${c.id}`, true));
  const bringBack = !!comesBackFrom && ticked("back", true);
  const action: "open" | "enquiry" | "update" =
    pickedChanges.length || bringBack ? "update" : pickedCourses.length ? "enquiry" : "open";
  const label =
    action === "open" ? "Open lead" : action === "update" ? "Update lead" : pickedCourses.length > 1 ? "Add enquiries" : "Add enquiry";

  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: ({ id, body }: { id: number; body: ApiEnquiredAgain }) => leadsService.enquiredAgain(id, body),
  });

  function run() {
    if (!selected) return;
    if (action === "open") {
      onDone(selected.id);
      return;
    }
    const lead = selected;
    const body: ApiEnquiredAgain = {
      updates: Object.fromEntries(pickedChanges.map((c) => [c.key, c.value])),
      courses: pickedCourses.map((c) => c.id),
      source: pickedCourses.length ? source : null,
      note: pickedCourses.length ? note.trim() : "",
      bring_back: bringBack,
    };
    save.mutate(
      { id: lead.id, body },
      {
        onSuccess: () => {
          toast.success(
            action === "update" ? "Lead updated" : pickedCourses.length > 1 ? "Enquiries added" : "Enquiry added",
            { description: nameOf(lead) },
          );
          for (const key of ["leads", "lead", "enquiries"]) void qc.invalidateQueries({ queryKey: [key] });
          onDone(lead.id);
        },
        onError: (e) => toast.error(apiErrorMessage(e, "Could not update the lead")),
      },
    );
  }

  return {
    selected,
    select: setPickedId,
    canEnquire,
    changes,
    courseRows,
    comesBackFrom,
    ticked,
    setTicked,
    anyCourse: pickedCourses.length > 0,
    note,
    setNote,
    label,
    run,
    running: save.isPending,
  };
}

/** A tick in the existing lead's list: a label, and what it changes. */
function TickRow({
  id,
  label,
  checked,
  disabled,
  onChange,
  children,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 items-center gap-3 px-3 py-2 text-sm",
        disabled ? "cursor-not-allowed opacity-60" : "hover:bg-muted/40 cursor-pointer",
      )}
    >
      <Checkbox id={id} checked={checked} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} />
      <span className={cn("shrink-0 font-medium", children != null && "w-28")}>{label}</span>
      {children != null && <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">{children}</span>}
    </label>
  );
}

/** A row without a tick, lined up with the ticked ones. */
function PlainRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-3 py-2 text-sm">
      <span className="size-4 shrink-0" />
      <span className="w-28 shrink-0 font-medium">{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Leads that already have the typed phone number. On a new lead (`existing`):
 * pick the lead, tick what to put on it, and save it there instead of making
 * a second lead.
 */
export function PhoneMatchBox({
  matches,
  existing,
  coursePicker,
  actions,
}: {
  matches: ApiPhoneMatch[];
  /** On a new lead: what to put on the lead found (useExistingLead). */
  existing?: ExistingLead;
  /** A course picker for the Enquiry row, when no course is picked on the form. */
  coursePicker?: ReactNode;
  /** Buttons under the box (the full page; the dialog has them in its footer). */
  actions?: ReactNode;
}) {
  const pickable = !!existing && matches.length > 1;
  const selected = existing?.selected;

  return (
    <div className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/5 p-4">
      <p className="text-sm font-semibold">{existing ? "Already a lead" : "Same phone number"}</p>
      <div className="space-y-2" role={pickable ? "radiogroup" : undefined}>
        {matches.map((m) => {
          const state = STATE[m.state] ?? STATE.new;
          const isPicked = pickable && selected?.id === m.id;
          return (
            <div
              key={m.id}
              role={pickable ? "radio" : undefined}
              aria-checked={pickable ? isPicked : undefined}
              tabIndex={pickable ? 0 : undefined}
              onClick={pickable ? () => existing.select(m.id) : undefined}
              onKeyDown={
                pickable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        existing.select(m.id);
                      }
                    }
                  : undefined
              }
              className={cn(
                "bg-card flex items-start gap-3 rounded-lg border px-3 py-2.5",
                pickable && "focus-visible:ring-ring/50 cursor-pointer outline-none focus-visible:ring-3",
                isPicked && "border-brand ring-brand/25 ring-2",
              )}
            >
              {pickable && (
                <span
                  aria-hidden
                  className={cn(
                    "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border",
                    isPicked ? "border-brand" : "border-input",
                  )}
                >
                  {isPicked && <span className="bg-brand size-2 rounded-full" />}
                </span>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className={cn("font-medium", !m.full_name && !m.username && "text-muted-foreground")}>
                    {m.full_name || m.username || "No name"}
                  </span>
                  <span className="text-muted-foreground font-mono text-xs">{m.reference_number}</span>
                  <Badge variant={state.variant}>{state.label}</Badge>
                </p>
                <p className="text-muted-foreground text-xs">
                  {[m.phone, m.secondary_phone, m.counselor_name, m.status_name].filter(Boolean).join(" · ")}
                </p>
                {m.enquiries.length > 0 && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {m.enquiries.map((e) => (
                      <span key={e.id} className="inline-flex items-center gap-1.5 text-xs">
                        {e.course_name ?? "—"}
                        <StagePill stage={e.stage} label={e.stage_display} />
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {/* An archived lead has no page until it is brought back. */}
              {!m.is_archived && (
                <Button size="sm" variant="ghost" asChild>
                  <Link to={`/leads/${m.id}`} onClick={(e) => e.stopPropagation()}>
                    Open
                  </Link>
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {existing && selected && <ExistingLeadTicks existing={existing} coursePicker={coursePicker} />}
      {actions && <div className="flex flex-wrap justify-end gap-2">{actions}</div>}
    </div>
  );
}

function ExistingLeadTicks({ existing, coursePicker }: { existing: ExistingLead; coursePicker?: ReactNode }) {
  const { selected, changes, courseRows, comesBackFrom, ticked, setTicked } = existing;
  if (!selected) return null;
  const pickCourse = existing.canEnquire && courseRows.length === 0 && coursePicker != null;
  if (!pickCourse && !courseRows.length && !changes.length && !comesBackFrom) return null;
  const rowId = (row: string) => `existing-${selected.id}-${row}`;

  return (
    <div className="bg-card divide-y rounded-lg border">
      {pickCourse && <PlainRow label="Enquiry">{coursePicker}</PlainRow>}
      {courseRows.map((c) => (
        <TickRow
          key={c.id}
          id={rowId(`course-${c.id}`)}
          label="Enquiry"
          checked={!c.openStage && ticked(`course:${c.id}`, true)}
          disabled={!!c.openStage}
          onChange={(on) => setTicked(`course:${c.id}`, on)}
        >
          <span className="min-w-0 truncate">{c.label}</span>
          {c.openStage && <span className="text-muted-foreground text-xs">Already open · {c.openStage}</span>}
        </TickRow>
      ))}
      {existing.anyCourse && (
        <PlainRow label="Note">
          <Input
            value={existing.note}
            onChange={(e) => existing.setNote(e.target.value)}
            placeholder="Optional"
            maxLength={2000}
            className="h-9"
          />
        </PlainRow>
      )}
      {changes.map((c) => (
        <TickRow
          key={c.key}
          id={rowId(c.key)}
          label={c.label}
          checked={ticked(c.key, c.fills)}
          onChange={(on) => setTicked(c.key, on)}
        >
          {c.from && (
            <>
              <span className="text-muted-foreground min-w-0 truncate">{c.from}</span>
              <ArrowRight className="text-muted-foreground size-3.5 shrink-0" />
            </>
          )}
          <span className="min-w-0 truncate font-medium">{c.to}</span>
        </TickRow>
      ))}
      {comesBackFrom && (
        <TickRow
          id={rowId("back")}
          label={`Bring back from ${comesBackFrom}`}
          checked={ticked("back", true)}
          onChange={(on) => setTicked("back", on)}
        />
      )}
    </div>
  );
}

/** Save as new lead, and the existing lead's save (its label says what it does). */
export function ExistingLeadButtons({
  existing,
  saving,
  onSaveNew,
}: {
  existing: ExistingLead;
  /** The new lead is being saved. */
  saving: boolean;
  onSaveNew: () => void;
}) {
  const busy = saving || existing.running;
  return (
    <>
      <Button type="button" variant="outline" disabled={busy} loading={saving} onClick={onSaveNew}>
        Save as new lead
      </Button>
      <Button type="button" variant="brand" disabled={busy || !existing.selected} loading={existing.running} onClick={existing.run}>
        {existing.label}
      </Button>
    </>
  );
}
