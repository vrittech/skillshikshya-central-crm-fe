import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { outcomeLabel } from "@/data/lead-lookups";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useRemoveCallRecording, useUpdateCall, useUploadCallRecording } from "@/hooks/use-leads";
import { followUpIso, splitFollowUp } from "@/lib/leads-format";
import type { Activity } from "@/types/leads";
import { FollowUpWhenFields, OutcomeSelect, RecordingField } from "./call-form-fields";
import { type CallRecording, recordingUpload } from "./use-log-call";
import { CallRecordingPlayer } from "./voice-notes";

interface EditCallForm {
  outcome: string;
  notes: string;
  recordingLink: string;
  recording: CallRecording;
  nextDate: string;
  nextTime: string;
  nextAction: string;
}

/**
 * Edit a logged call — outcome, notes, recording, and next steps.
 * Backend: PATCH /api/leads/{id}/calls/{callId}/ (duration & caller are locked);
 * the recording goes to /calls/{callId}/recording/.
 */
export function EditCallDialog({
  leadId,
  call,
  onClose,
}: {
  leadId: number;
  call: Activity | null;
  onClose: () => void;
}) {
  const { user, hasPerm } = useAuth();
  const updateCall = useUpdateCall(leadId);
  const statusesQ = useLeadStatuses(call != null);
  // The outcome's status, by name. An older call may have an outcome that is no status.
  const statusOf = (outcome?: string) =>
    outcome
      ? statusesQ.data?.results.find((s) => s.name.trim().toLowerCase() === outcome.trim().toLowerCase())
      : undefined;
  const initialStatus = statusOf(call?.outcome);
  const uploadRecording = useUploadCallRecording(leadId);
  const removeRecording = useRemoveCallRecording(leadId);
  const [form, setForm] = useState<EditCallForm>({
    outcome: "",
    notes: "",
    recordingLink: "",
    recording: null,
    nextDate: "",
    nextTime: "",
    nextAction: "",
  });
  const [recordingGone, setRecordingGone] = useState(false);
  const [recording, setRecording] = useState(false);

  // Re-seed the form whenever a different call is opened.
  useEffect(() => {
    if (call) {
      const next = splitFollowUp(call.followUpAt);
      setForm({
        outcome: initialStatus ? String(initialStatus.id) : "",
        notes: call.notes ?? "",
        recordingLink: call.recordingUrl ?? "",
        recording: null,
        nextDate: next.date,
        nextTime: next.time,
        nextAction: call.nextAction ?? "",
      });
      setRecordingGone(false);
    }
  }, [call, initialStatus]);

  const current = recordingGone ? undefined : call?.recording;
  const canRemove = !!user && !!current && (current.createdBy === user.id || hasPerm("lead.delete_leadcall"));
  const saving = updateCall.isPending || uploadRecording.isPending;

  const set = <K extends keyof EditCallForm>(k: K, v: EditCallForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function submit() {
    if (!call?.apiCallId) return;
    try {
      await updateCall.mutateAsync({
        callId: call.apiCallId,
        payload: {
          // Only a new pick is sent: it sets the outcome, and the lead's status on its newest call.
          ...(form.outcome && form.outcome !== String(initialStatus?.id ?? "")
            ? { status: Number(form.outcome) }
            : {}),
          notes: form.notes.trim() || null,
          recording_url: form.recordingLink.trim() || null,
          next_followup_at: form.nextDate ? followUpIso(form.nextDate, form.nextTime) : null,
          next_action: form.nextAction.trim() || null,
        },
      });
      if (form.recording) {
        const { file, seconds } = await recordingUpload(form.recording);
        await uploadRecording.mutateAsync({ callId: call.apiCallId, file, durationSeconds: seconds });
      }
    } catch {
      return; // the hooks show the error
    }
    onClose();
  }

  return (
    <Dialog open={call != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit call — {call?.performedBy}</DialogTitle>
          <DialogDescription>
            Call duration and direction are locked after logging.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label>Outcome</Label>
            <OutcomeSelect
              value={form.outcome}
              onChange={(v) => set("outcome", v)}
              placeholder={call?.outcome && !initialStatus ? outcomeLabel(call.outcome) : undefined}
            />
          </div>
          <div className="grid gap-2">
            <Label>Notes</Label>
            <Textarea
              rows={3}
              placeholder="What did the caller say?"
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            {current && call?.apiCallId ? (
              <>
                <Label>Recording</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <CallRecordingPlayer leadId={leadId} callId={call.apiCallId} seconds={current.durationSeconds} />
                  {canRemove && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      disabled={removeRecording.isPending}
                      onClick={() =>
                        removeRecording.mutate(call.apiCallId as number, { onSuccess: () => setRecordingGone(true) })
                      }
                    >
                      <Trash2 /> Remove
                    </Button>
                  )}
                </div>
                <RecordingField
                  label=""
                  value={form.recording}
                  onChange={(r) => set("recording", r)}
                  onBusyChange={setRecording}
                  disabled={saving}
                />
              </>
            ) : (
              <RecordingField
                value={form.recording}
                onChange={(r) => set("recording", r)}
                onBusyChange={setRecording}
                disabled={saving}
              />
            )}
          </div>
          {form.recordingLink && (
            <div className="grid gap-2">
              <Label>Recording link</Label>
              <Input value={form.recordingLink} onChange={(e) => set("recordingLink", e.target.value)} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <FollowUpWhenFields
              dateLabel="Next follow-up"
              date={form.nextDate}
              time={form.nextTime}
              onDate={(v) => set("nextDate", v)}
              onTime={(v) => set("nextTime", v)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Next action</Label>
            <Input
              placeholder="e.g. Send fee plan on WhatsApp"
              value={form.nextAction}
              onChange={(e) => set("nextAction", e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button loading={saving} variant="brand" onClick={() => void submit()} disabled={saving || recording}>
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
