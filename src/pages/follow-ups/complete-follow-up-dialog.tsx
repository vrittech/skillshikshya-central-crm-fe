import { useCallback, useState } from "react";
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
import { useRole } from "@/context/role";
import { useCompleteFollowup } from "@/hooks/use-followups";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { counselorNeededIn } from "@/lib/counselor-needed";
import { callTimeErrorOf, parseCallTime } from "@/lib/call-time";
import { followUpIso, formatDateToNepalIso, morningOf } from "@/lib/leads-format";
import {
  EMPTY_NEXT_BATCH,
  type NextBatchDraft,
  type NextBatchErrors,
  nextBatchBody,
  nextBatchErrorsOf,
  nextBatchProblems,
  nextBatchToast,
} from "@/lib/next-batch";
import { ActionChips } from "@/pages/leads/components/action-chips";
import { AssignYourselfDialog } from "@/pages/leads/components/assign-yourself";
import { DurationField, SuggestionChips } from "@/pages/leads/components/call-form-fields";
import { EnrollDialog } from "@/pages/leads/components/enroll-dialog";
import { NextBatchFields } from "@/pages/leads/components/next-batch-fields";
import type { ApiFollowup, ApiLeadAction } from "@/types/leads-api";
import { type When, WhenPicker } from "./when-picker";

const HOUR = 60 * 60_000;
const HAPPENED = ["Talked", "Call not received", "Will visit office", "Needs time to decide", "Asked for fee details"];

/** The follow-up being completed and the lead it is for. */
export interface CompleteTarget {
  leadApiId: number;
  followupId: number;
  leadName: string;
  purpose?: string | null;
  /** The follow-up's time of day ("" for any time), kept for the next one. */
  time?: string;
  isConverted?: boolean;
  statusId?: number | null;
  courseId?: number | null;
  /** The lead's course name, for the Interested in next batch toast. */
  courseName?: string | null;
}

/**
 * Complete a follow-up: what happened, the lead's status, an action (Settings ›
 * Actions) and the next follow-up. Not interested and Interested in next batch
 * move the lead to that tab; Enrolled opens Convert to student once saved.
 */
export function CompleteFollowUpDialog({
  open,
  onClose,
  target,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  target: CompleteTarget | null;
  /** After saving, with the new follow-up when one was set. */
  onDone?: (next: ApiFollowup | null) => void;
}) {
  const [enroll, setEnroll] = useState<CompleteTarget | null>(null);
  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {target && (
            <CompleteForm
              key={target.followupId}
              target={target}
              onCancel={onClose}
              onSaved={(followup, convert) => {
                onClose();
                onDone?.(followup);
                if (convert) setEnroll(target);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <EnrollDialog
        open={enroll != null}
        onClose={() => setEnroll(null)}
        leadId={enroll?.leadApiId}
        leadName={enroll?.leadName}
        primaryCourseId={enroll?.courseId}
        usePending
      />
    </>
  );
}

/** The dialog's fields; mounted on each open, so it starts empty. */
function CompleteForm({
  target,
  onCancel,
  onSaved,
}: {
  target: CompleteTarget;
  onCancel: () => void;
  /** `convert`: the Enrolled action was picked, so Convert to student opens next. */
  onSaved: (followup: ApiFollowup | null, convert: boolean) => void;
}) {
  const { can } = useRole();
  const complete = useCompleteFollowup();
  const statusesQ = useLeadStatuses(true);
  const [notes, setNotes] = useState("");
  // Starts on the lead's status; only a different one is sent.
  const [statusId, setStatusId] = useState(target.statusId != null ? String(target.statusId) : "");
  const [action, setAction] = useState<ApiLeadAction | null>(null);
  const [when, setWhen] = useState<When | null>(null);
  const [purpose, setPurpose] = useState(target.purpose ?? "");
  const [talkTime, setTalkTime] = useState("");
  const [talkTimeError, setTalkTimeError] = useState<string>();
  // Talk time logs a call: only the lead's counselor does. Set when the server asks.
  const [askCounselor, setAskCounselor] = useState<{ counselor: string | null } | null>(null);

  // Interested in next batch: which batch; the backend sets the call a week before it starts.
  const [nextBatch, setNextBatch] = useState<NextBatchDraft>(EMPTY_NEXT_BATCH);
  const [batchErrors, setBatchErrors] = useState<NextBatchErrors>({});
  const changeNextBatch = useCallback((d: NextBatchDraft) => {
    setNextBatch(d);
    setBatchErrors({});
  }, []);
  const wantsBatch = action?.kind === "next_batch";

  const statuses = (statusesQ.data?.results ?? []).filter((s) => s.is_active || String(s.id) === statusId);
  const status = statusId && Number(statusId) !== target.statusId ? Number(statusId) : null;
  const talkSeconds = parseCallTime(talkTime);
  // A lead marked not interested gets no follow-up; next batch gets its own.
  const canFollowUp = can("followups.add") && action?.kind !== "not_interested" && !wantsBatch;
  const next = canFollowUp && when?.date ? "follow_up" : "done";
  const convert = action?.kind === "enrolled" && (can("enrollment.create") || can("enrollment.manage"));

  function save() {
    if (talkSeconds == null) return;
    if (wantsBatch) {
      const problems = nextBatchProblems(nextBatch);
      if (Object.keys(problems).length) {
        setBatchErrors(problems);
        return;
      }
    }
    const at = next === "follow_up" && when ? followUpIso(when.date, when.time) : undefined;
    complete.mutate(
      {
        leadApiId: target.leadApiId,
        followupId: target.followupId,
        body: {
          next,
          notes: notes.trim(),
          status,
          ...(action && { action: action.id }),
          ...(talkSeconds && { talk_seconds: talkSeconds }),
          ...(wantsBatch && { next_batch: nextBatchBody(nextBatch) }),
          ...(at &&
            when && {
              scheduled_at: at,
              reminder_at: when.time ? formatDateToNepalIso(new Date(new Date(at).getTime() - HOUR)) : morningOf(when.date),
              purpose: purpose.trim() || null,
            }),
        },
        done: wantsBatch ? nextBatchToast(nextBatch, target.courseName) : undefined,
      },
      {
        onSuccess: (data) => onSaved(data.next_followup, convert),
        onError: (e) => {
          const needed = counselorNeededIn(e);
          if (needed) setAskCounselor(needed);
          setBatchErrors(nextBatchErrorsOf(e));
          setTalkTimeError(callTimeErrorOf(e));
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Complete follow-up</DialogTitle>
        <DialogDescription className="truncate">
          {[target.leadName, target.purpose].filter(Boolean).join(" · ")}
        </DialogDescription>
      </DialogHeader>
      <form
        id="complete-follow-up"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="followup-happened">What happened?</Label>
          <SuggestionChips options={HAPPENED} value={notes} onChange={setNotes} />
          <Textarea
            id="followup-happened"
            rows={2}
            value={notes}
            placeholder="What happened?"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {can("calls.log") && (
          <DurationField
            id="followup-talk-time"
            label="Talk time"
            value={talkTime}
            onChange={(v) => {
              setTalkTime(v);
              setTalkTimeError(undefined);
            }}
            error={talkTimeError}
          />
        )}

        {statuses.length > 0 && (
          <div className="grid gap-2">
            <Label>Status</Label>
            <Select value={statusId} onValueChange={setStatusId}>
              <SelectTrigger aria-label="Status" className="w-full">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    <span className="size-2 rounded-full" style={{ backgroundColor: s.color || "#64748b" }} />
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="grid gap-2">
          <Label>Action</Label>
          <ActionChips value={action?.id ?? null} onChange={setAction} converted={target.isConverted} />
          {wantsBatch && (
            <NextBatchFields
              courseId={target.courseId}
              value={nextBatch}
              onChange={changeNextBatch}
              errors={batchErrors}
            />
          )}
        </div>

        {canFollowUp && (
          <div className="grid gap-3 rounded-lg border p-3">
            <div className="grid gap-2">
              <Label>Next follow-up</Label>
              <WhenPicker value={when} onChange={setWhen} time={target.time ?? ""} />
            </div>
            {when?.date && (
              <div className="grid gap-2">
                <Label htmlFor="followup-next-purpose">Purpose</Label>
                <Input
                  id="followup-next-purpose"
                  value={purpose}
                  placeholder="Purpose"
                  onChange={(e) => setPurpose(e.target.value)}
                />
              </div>
            )}
          </div>
        )}

      </form>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="complete-follow-up"
          variant="brand"
          disabled={talkSeconds == null}
          loading={complete.isPending}
        >
          {next === "follow_up" ? "Complete and set next" : "Complete"}
        </Button>
      </DialogFooter>
      <AssignYourselfDialog
        lead={{
          apiId: target.leadApiId,
          fullName: target.leadName,
          assignedTo: askCounselor?.counselor ? "other" : null,
          assignedToName: askCounselor?.counselor,
        }}
        open={askCounselor != null}
        onCancel={() => setAskCounselor(null)}
        onAssigned={() => {
          setAskCounselor(null);
          save();
        }}
      />
    </>
  );
}
