import { Phone, PhoneMissed, X } from "lucide-react";
import { useCallback, useState } from "react";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import { useLeadOptions } from "@/hooks/use-lead-options";
import { useApiLead } from "@/hooks/use-leads";
import type { ApiLead, ApiLeadAction } from "@/types/leads-api";
import { apiErrorMessage } from "@/lib/api";
import { parseCallTime } from "@/lib/call-time";
import { followUpIso, formatPhone, splitFollowUp } from "@/lib/leads-format";
import { sameNumber } from "@/lib/phone";
import {
  EMPTY_NEXT_BATCH,
  type NextBatchDraft,
  type NextBatchErrors,
  nextBatchBody,
  nextBatchErrorsOf,
  nextBatchProblems,
  nextBatchToast,
} from "@/lib/next-batch";
import { NEXT_ACTIONS, SWITCH_COURSE, minutesFromNow } from "@/lib/quick-times";
import {
  DirectionChips,
  DurationField,
  FollowUpWhenFields,
  OutcomeSelect,
  RecordingField,
  SuggestionChips,
} from "./call-form-fields";
import { ActionChips } from "./action-chips";
import { AssignYourselfDialog } from "./assign-yourself";
import { EnrollDialog } from "./enroll-dialog";
import { NextBatchFields } from "./next-batch-fields";
import { type CounselorOf, useCounselorCheck } from "./use-counselor-check";
import { useCallNotReceived } from "./use-call-not-received";
import { type CallDraft, EMPTY_CALL, useLogCall } from "./use-log-call";

/** When the call was, in one tap (Add call). */
const CALLED_AT = [
  { label: "Now", minutes: 0 },
  { label: "15 min ago", minutes: 15 },
  { label: "30 min ago", minutes: 30 },
  { label: "1 hour ago", minutes: 60 },
];

export interface LogCallLead extends CounselorOf {
  apiId?: number;
  fullName?: string;
  primaryPhone?: string | null;
  secondaryPhone?: string | null;
  /** The number to start on: a follow-up's, when it is not the lead's phone. */
  callPhone?: string | null;
}

/** The numbers a call can be on, each once however it was typed. */
function numbersOf(...phones: (string | null | undefined)[]): string[] {
  const found: string[] = [];
  for (const phone of phones) {
    const number = phone?.trim();
    if (number && !found.some((f) => sameNumber(f, number))) found.push(number);
  }
  return found;
}

/** A picked lead's counselor, from the lead list. */
function counselorOf(lead: ApiLead | undefined): CounselorOf | null {
  if (!lead) return null;
  return {
    apiId: lead.id,
    fullName: lead.full_name || lead.username || undefined,
    assignedTo: lead.assigned_counselor != null ? String(lead.assigned_counselor) : null,
    assignedToName: lead.assigned_counselor_name,
  };
}

/** The lead to convert after a call marked Enrolled. */
type EnrollTarget = { apiId: number; name?: string };

/**
 * Log a call: direction, action, outcome, the recording, notes and the next follow-up.
 * With `pickLead` the lead and the call's time are chosen in the form (the Calls page).
 * Only the lead's counselor logs a call: anyone else is asked to assign themselves first.
 * An Enrolled action opens Convert to student once the call is saved.
 */
export function LogCallDialog({
  open,
  onClose,
  lead,
  pickLead = false,
}: {
  open: boolean;
  onClose: () => void;
  lead?: LogCallLead | null;
  pickLead?: boolean;
}) {
  const counselor = useCounselorCheck(pickLead ? null : lead);
  const asking = open && counselor.needed;
  const [enroll, setEnroll] = useState<EnrollTarget | null>(null);
  return (
    <>
      <AssignYourselfDialog lead={lead} open={asking} onCancel={onClose} onAssigned={counselor.assigned} />
      <Dialog open={open && !asking} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[94dvh] overflow-y-auto sm:max-w-5xl sm:p-7">
          <LogCallForm lead={lead ?? null} pickLead={pickLead} onClose={onClose} onEnroll={setEnroll} />
        </DialogContent>
      </Dialog>
      <EnrollDialog
        open={enroll != null}
        onClose={() => setEnroll(null)}
        leadId={enroll?.apiId}
        leadName={enroll?.name}
        usePending
      />
    </>
  );
}

function LogCallForm({
  lead,
  pickLead,
  onClose,
  onEnroll,
}: {
  lead: LogCallLead | null;
  pickLead: boolean;
  onClose: () => void;
  onEnroll: (target: EnrollTarget) => void;
}) {
  const { can } = useRole();
  const [action, setAction] = useState<ApiLeadAction | null>(null);
  const now = splitFollowUp(new Date().toISOString());
  const [call, setCall] = useState<CallDraft>(() =>
    pickLead ? { ...EMPTY_CALL, callDate: now.date, callTime: now.time } : EMPTY_CALL,
  );
  const [recording, setRecording] = useState(false);
  const [pickedLead, setPickedLead] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const leadOptionsQ = useLeadOptions(pickLead ? leadSearch : "");
  const [pickedPhone, setPickedPhone] = useState<string | null>(null);
  const [pickedSecondary, setPickedSecondary] = useState<string | null>(null);
  const [pickedCounselor, setPickedCounselor] = useState<CounselorOf | null>(null);
  const pickCheck = useCounselorCheck(pickedCounselor);
  // The number the call was on: the lead's phone, its second phone, or a follow-up's.
  const secondary = pickLead ? pickedSecondary : lead?.secondaryPhone;
  const numbers = pickLead
    ? numbersOf(pickedPhone, pickedSecondary)
    : numbersOf(lead?.primaryPhone, lead?.secondaryPhone, lead?.callPhone);
  const [number, setNumber] = useState<string | null>(null);
  const chosen =
    numbers.find((n) => sameNumber(n, number)) ??
    numbers.find((n) => sameNumber(n, lead?.callPhone)) ??
    numbers[0] ??
    null;
  const target: LogCallLead | null = pickLead
    ? pickedLead
      ? { apiId: Number(pickedLead), primaryPhone: chosen }
      : null
    : lead && { ...lead, primaryPhone: chosen };
  const logCall = useLogCall(target);
  const notReceived = useCallNotReceived(target);
  const set = <K extends keyof CallDraft>(k: K, v: CallDraft[K]) => setCall((c) => ({ ...c, [k]: v }));
  // The lead's course: the batches it can wait for, and what Switch course moves from.
  const apiLeadQ = useApiLead(target?.apiId);
  const apiLead = apiLeadQ.data?.id === target?.apiId ? apiLeadQ.data : undefined;
  const leadCourse = apiLead?.primary_course ?? null;

  // Interested in next batch: which batch and when it starts.
  const [nextBatch, setNextBatch] = useState<NextBatchDraft>(EMPTY_NEXT_BATCH);
  const [nextBatchErrors, setNextBatchErrors] = useState<NextBatchErrors>({});
  const changeNextBatch = useCallback((d: NextBatchDraft) => {
    setNextBatch(d);
    setNextBatchErrors({});
  }, []);
  const wantsBatch = action?.kind === "next_batch";

  // Switch course: the lead's new main course.
  const [switchOpen, setSwitchOpen] = useState(false);
  const [switchTo, setSwitchTo] = useState<{ id: number; name: string } | null>(null);
  const [courseSearch, setCourseSearch] = useState("");
  const coursesQ = useCourses(1, 20, courseSearch);
  const courseOptions = (coursesQ.data?.results ?? [])
    .filter((c) => c.id !== leadCourse?.id)
    .map((c) => ({ value: String(c.id), label: c.name }));

  function pickNextAction(v: string) {
    set("nextAction", v);
    if (v === SWITCH_COURSE) {
      setSwitchOpen(true);
    } else if (call.nextAction.trim() === SWITCH_COURSE) {
      // Another next action: no switch.
      setSwitchTo(null);
      setSwitchOpen(false);
    }
  }
  function clearSwitch() {
    setSwitchTo(null);
    setSwitchOpen(false);
    if (call.nextAction.trim() === SWITCH_COURSE) set("nextAction", "");
  }

  function pickAction(picked: ApiLeadAction | null) {
    setAction(picked);
    if (picked?.kind !== "next_batch") setNextBatchErrors({});
    // A lead marked not interested gets no follow-up.
    setCall((c) => ({
      ...c,
      action: picked?.id ?? null,
      ...(picked?.kind === "not_interested" && { nextDate: "", nextTime: "" }),
    }));
  }
  const noFollowUp = action?.kind === "not_interested";

  // The server's refusal of the length (no minutes left), shown on the field.
  const [durationError, setDurationError] = useState<string | null>(null);

  async function submit() {
    setDurationError(null);
    let draft: CallDraft = call;
    if (wantsBatch) {
      const problems = nextBatchProblems(nextBatch);
      if (Object.keys(problems).length) {
        setNextBatchErrors(problems);
        return;
      }
      draft = {
        ...draft,
        nextBatch: nextBatchBody(nextBatch),
        savedMessage: nextBatchToast(nextBatch, leadCourse?.name),
      };
    }
    if (switchTo) draft = { ...draft, switchCourse: switchTo.id };
    const failed = (e: unknown) => {
      setNextBatchErrors(nextBatchErrorsOf(e));
      const message = apiErrorMessage(e);
      if (/call minutes|duration/i.test(message)) setDurationError(message);
    };
    if (!(await logCall.log(draft, failed))) return;
    const convert = action?.kind === "enrolled" && (can("enrollment.create") || can("enrollment.manage"));
    if (convert && target?.apiId != null) onEnroll({ apiId: target.apiId, name: lead?.fullName });
    onClose();
  }

  // Same as the side panel's chip: saved at once, at the picked time on Add call.
  async function callNotReceived() {
    const at = pickLead && call.callDate ? followUpIso(call.callDate, call.callTime || "12:00") : undefined;
    if (await notReceived.record(at)) onClose();
  }

  const saving = logCall.saving || notReceived.pending;

  const actions = (
    <div className="flex shrink-0 items-center gap-2">
      <Button variant="outline" onClick={onClose} disabled={saving}>
        Cancel
      </Button>
      <Button
        loading={logCall.saving}
        variant="brand"
        onClick={() => void submit()}
        disabled={
          saving || recording || target?.apiId == null || (pickLead && !call.callDate) || parseCallTime(call.duration) == null
        }
      >
        {pickLead ? "Add call" : "Log call"}
      </Button>
    </div>
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
        <DialogHeader className="min-w-0">
          <DialogTitle className="truncate">{pickLead ? "Add call" : `Log a call — ${lead?.fullName ?? "lead"}`}</DialogTitle>
          <DialogDescription className="sr-only">Call details</DialogDescription>
        </DialogHeader>
        {actions}
      </div>

      {pickLead && (
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label required>Lead</Label>
            <Combobox
              value={pickedLead}
              onChange={(v) => {
                const picked = leadOptionsQ.leads.find((l) => String(l.id) === v);
                setPickedLead(v);
                setPickedPhone(picked?.phone ?? null);
                setPickedSecondary(picked?.secondary_phone ?? null);
                setNumber(null);
                setPickedCounselor(counselorOf(picked));
              }}
              onSearchChange={setLeadSearch}
              options={leadOptionsQ.options}
              loading={leadOptionsQ.isLoading && !!leadSearch}
              placeholder="Search leads by name or phone…"
              searchPlaceholder="Type to search…"
              emptyText="No leads match."
            />
          </div>
          <div className="grid content-start gap-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label required>Date</Label>
                <Input type="date" value={call.callDate ?? ""} onChange={(e) => set("callDate", e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label>Time</Label>
                <Input type="time" value={call.callTime ?? ""} onChange={(e) => set("callTime", e.target.value)} />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CALLED_AT.map((c) => {
                const at = minutesFromNow(-c.minutes);
                return (
                  <Chip
                    key={c.label}
                    active={call.callDate === at.date && call.callTime === at.time}
                    onClick={() => setCall((d) => ({ ...d, callDate: at.date, callTime: at.time }))}
                  >
                    {c.label}
                  </Chip>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        <div className="grid content-start gap-4">
          {numbers.length > 1 && (
            <div className="grid gap-2">
              <Label>Number</Label>
              <div className="flex flex-wrap gap-1.5">
                {numbers.map((n) => (
                  <Chip key={n} active={n === chosen} onClick={() => setNumber(n)}>
                    <Phone /> {formatPhone(n)}
                    {sameNumber(n, secondary) && " · Secondary"}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-2">
            <Label>Direction</Label>
            <DirectionChips value={call.direction} onChange={(v) => set("direction", v)} />
          </div>
          <div className="grid gap-2">
            <Label>Action</Label>
            <ActionChips value={call.action} onChange={pickAction}>
              <Chip
                onClick={() => void callNotReceived()}
                disabled={saving || recording || target?.apiId == null}
              >
                <PhoneMissed /> Call not received
              </Chip>
            </ActionChips>
            {wantsBatch && (
              <NextBatchFields
                courseId={leadCourse?.id}
                value={nextBatch}
                onChange={changeNextBatch}
                errors={nextBatchErrors}
              />
            )}
          </div>
          <div className="grid gap-2">
            <Label>Outcome</Label>
            <OutcomeSelect value={call.outcome} onChange={(v) => set("outcome", v)} />
          </div>
          <RecordingField
            value={call.recording}
            onChange={(r) => setCall((c) => ({ ...c, recording: r }))}
            onBusyChange={setRecording}
            disabled={saving}
          />
          <DurationField
            value={call.duration}
            error={durationError}
            onChange={(v) => {
              set("duration", v);
              setDurationError(null);
            }}
          />
        </div>

        <div className="grid content-start gap-4">
          <div className="grid gap-2">
            <Label>Notes</Label>
            <Textarea
              rows={3}
              placeholder="What did the caller say?"
              value={call.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>
          {!noFollowUp && (
            <div className="grid grid-cols-2 gap-4">
              <FollowUpWhenFields
                dateLabel="Next follow-up"
                date={call.nextDate}
                time={call.nextTime}
                onDate={(v) => set("nextDate", v)}
                onTime={(v) => set("nextTime", v)}
              />
            </div>
          )}
          <div className="grid gap-2">
            <Label>Next action</Label>
            <Input
              placeholder="e.g. Send fee plan on WhatsApp"
              value={call.nextAction}
              onChange={(e) => set("nextAction", e.target.value)}
            />
            <SuggestionChips options={NEXT_ACTIONS} value={call.nextAction} onChange={pickNextAction} />
            {switchTo ? (
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                <span className="bg-brand-fixed-dim/20 text-brand-container inline-flex items-center gap-1 rounded-full border py-0.5 pr-1 pl-2.5 text-xs font-medium">
                  Switch to: {switchTo.name}
                  <button
                    type="button"
                    className="hover:bg-foreground/10 cursor-pointer rounded-full p-0.5"
                    aria-label="Don't switch the course"
                    onClick={clearSwitch}
                  >
                    <X className="size-3" />
                  </button>
                </span>
                {leadCourse && <span className="text-muted-foreground text-xs">from {leadCourse.name}</span>}
              </div>
            ) : (
              switchOpen && (
                <div className="grid gap-1.5">
                  <Combobox
                    value=""
                    onChange={(v) => {
                      const course = coursesQ.data?.results.find((c) => String(c.id) === v);
                      if (course) setSwitchTo({ id: course.id, name: course.name });
                      set("nextAction", SWITCH_COURSE);
                    }}
                    onSearchChange={setCourseSearch}
                    options={courseOptions}
                    loading={coursesQ.isFetching && !!courseSearch}
                    placeholder="Switch to which course?"
                    searchPlaceholder="Search courses…"
                    emptyText="No courses match."
                  />
                  {leadCourse && (
                    <p className="text-muted-foreground text-xs">Now: {leadCourse.name}. Its enquiry stays on the lead.</p>
                  )}
                </div>
              )
            )}
          </div>
        </div>
      </div>
      {pickLead && (
        <AssignYourselfDialog
          lead={pickedCounselor}
          open={pickCheck.needed}
          onCancel={() => {
            setPickedLead("");
            setPickedPhone(null);
            setPickedSecondary(null);
            setPickedCounselor(null);
          }}
          onAssigned={pickCheck.assigned}
        />
      )}
    </>
  );
}
