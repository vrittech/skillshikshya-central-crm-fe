import { useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { toast } from "sonner";
import type { RecordedAudio } from "@/components/voice-recorder";
import { useAuth } from "@/context/auth";
import { useAddCall, useUploadCallRecording } from "@/hooks/use-leads";
import { fileSeconds } from "@/lib/audio-waveform";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { minutesText } from "@/lib/call-minutes";
import { parseCallTime } from "@/lib/call-time";
import { followUpIso } from "@/lib/leads-format";
import type { ApiCallDirection, ApiNextBatchBody } from "@/types/leads-api";

/** A call's recording: made here with the microphone, or a file from the phone or computer. */
export type CallRecording = { voice: RecordedAudio } | { file: File } | null;

const EXTENSIONS: Record<string, string> = { "audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a" };

/** The file to upload and its length in seconds. */
export async function recordingUpload(recording: NonNullable<CallRecording>) {
  if ("file" in recording) return { file: recording.file, seconds: await fileSeconds(recording.file) };
  const { blob, seconds } = recording.voice;
  const ext = EXTENSIONS[blob.type.split(";")[0]] ?? "webm";
  return { file: new File([blob], `call-recording.${ext}`, { type: blob.type }), seconds };
}

export interface CallDraft {
  direction: ApiCallDirection;
  /** The action picked (Settings › Actions), or null. */
  action: number | null;
  /** The lead status picked as the outcome (its id), or empty. */
  outcome: string;
  /** As typed. A bare integer is seconds, and "1.5" or "1:5" is 1 min 5 sec. */
  duration: string;
  recording: CallRecording;
  /** When the call was made; empty means now. */
  callDate?: string;
  callTime?: string;
  notes: string;
  nextDate: string;
  nextTime: string;
  nextAction: string;
  /** With the Interested in next batch action: the batch they wait for. */
  nextBatch?: ApiNextBatchBody;
  /** The lead's main course becomes this one (Switch course). */
  switchCourse?: number | null;
  /** The toast once saved, in place of "Call logged". */
  savedMessage?: string;
}

export const EMPTY_CALL: CallDraft = {
  direction: "outbound",
  action: null,
  outcome: "",
  duration: "",
  recording: null,
  notes: "",
  nextDate: "",
  nextTime: "",
  nextAction: "",
};

/** Duration validation and insufficient balance errors belong beside the input. */
export function callDurationError(error: unknown): string | null {
  const fields = fieldErrorsOf(error);
  if (fields.duration_input || fields.duration_seconds) return fields.duration_input || fields.duration_seconds;
  const message = apiErrorMessage(error, "");
  return /insufficient call minutes/i.test(message) ? message : null;
}

/**
 * Log a call on a lead, then upload its recording if one was picked. The
 * call is kept even if the recording fails (it can be added from Edit call).
 * `log` resolves true once the call is saved.
 */
export function useLogCall(lead: { apiId?: number; primaryPhone?: string | null } | null) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const message = useRef<string | undefined>(undefined);
  const addCall = useAddCall(lead?.apiId, (_payload, result) => {
    const confirmation = message.current ?? "Call logged";
    return result.remaining_seconds != null
      ? `${confirmation} · ${minutesText(result.remaining_seconds)} remaining`
      : confirmation;
  }, true);
  const uploadRecording = useUploadCallRecording(lead?.apiId);

  /** Return false on failure and pass the error to the form for field messages. */
  async function log(call: CallDraft, onError?: (error: unknown) => void): Promise<boolean> {
    if (lead?.apiId == null) return false;
    const seconds = parseCallTime(call.duration);
    if (seconds == null) return false;
    message.current = call.savedMessage;
    let saved;
    try {
      saved = await addCall.mutateAsync({
        call_timestamp: call.callDate ? followUpIso(call.callDate, call.callTime || "12:00") : new Date().toISOString(),
        caller: user?.id ?? null,
        direction: call.direction,
        action: call.action,
        status: call.outcome ? Number(call.outcome) : null,
        duration_input: call.duration.trim() ? call.duration : "0",
        notes: call.notes.trim() || null,
        next_followup_at: call.nextDate ? followUpIso(call.nextDate, call.nextTime) : null,
        next_action: call.nextAction.trim() || null,
        phone_number: lead.primaryPhone ?? null,
        ...(call.nextBatch && { next_batch: call.nextBatch }),
        ...(call.switchCourse != null && { switch_course: call.switchCourse }),
      });
    } catch (e) {
      if (!callDurationError(e)) toast.error(apiErrorMessage(e, "Could not log call"));
      onError?.(e);
      return false;
    }
    // A switched course: the header, the enquiries (the old one stays, not main) and the history.
    if (call.switchCourse != null) void qc.invalidateQueries({ queryKey: ["enquiries"] });
    if (call.recording) {
      const { file, seconds: recordingSeconds } = await recordingUpload(call.recording);
      await uploadRecording
        .mutateAsync({ callId: saved.id, file, durationSeconds: recordingSeconds })
        .catch(() => undefined);
    }
    return true;
  }

  return { log, saving: addCall.isPending || uploadRecording.isPending };
}
