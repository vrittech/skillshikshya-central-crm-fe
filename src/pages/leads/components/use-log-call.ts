import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useRef } from "react";
import type { RecordedAudio } from "@/components/voice-recorder";
import { useAuth } from "@/context/auth";
import { useAddCall, useUploadCallRecording } from "@/hooks/use-leads";
import { fieldErrorsOf } from "@/lib/api";
import { fileSeconds } from "@/lib/audio-waveform";
import { minutesText } from "@/lib/call-minutes";
import { parseDurationToSeconds } from "@/lib/call-time";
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
  /** As typed: "4:19", "4.19", "4m19s" or "259" are all 259 seconds (lib/call-time.ts). */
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

/**
 * A refusal that belongs under the Duration field: a length the server can't
 * read, or not enough call minutes ("required 270 seconds, available 120 seconds").
 */
export function durationErrorOf(error: unknown): string | undefined {
  const fields = fieldErrorsOf(error);
  const field = fields.duration_input ?? fields.duration_seconds;
  if (field) return field;
  if (!axios.isAxiosError(error)) return undefined;
  const sent: unknown = (error.response?.data as { detail?: unknown } | undefined)?.detail;
  const detail = Array.isArray(sent) ? String(sent[0]) : typeof sent === "string" ? sent : "";
  if (!/insufficient call minutes/i.test(detail)) return undefined;
  const figures = /required (\d+) seconds, available (\d+) seconds/i.exec(detail);
  if (!figures) return detail;
  return `Not enough call minutes: this call needs ${minutesText(Number(figures[1]))} and you have ${minutesText(Number(figures[2]))} left.`;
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

/**
 * Log a call on a lead, then upload its recording if one was picked. The
 * call is kept even if the recording fails (it can be added from Edit call).
 * `log` resolves true once the call is saved.
 */
export function useLogCall(lead: { apiId?: number; primaryPhone?: string | null } | null) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const message = useRef<string | undefined>(undefined);
  const addCall = useAddCall(lead?.apiId, () => message.current ?? "Call logged");
  const uploadRecording = useUploadCallRecording(lead?.apiId);

  /** `onError` gets the error too (the hook toasts it), e.g. to show a field's message. */
  async function log(call: CallDraft, onError?: (error: unknown) => void): Promise<boolean> {
    if (lead?.apiId == null) return false;
    const seconds = parseDurationToSeconds(call.duration);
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
        duration_seconds: seconds,
        notes: call.notes.trim() || null,
        next_followup_at: call.nextDate ? followUpIso(call.nextDate, call.nextTime) : null,
        next_action: call.nextAction.trim() || null,
        phone_number: lead.primaryPhone ?? null,
        ...(call.nextBatch && { next_batch: call.nextBatch }),
        ...(call.switchCourse != null && { switch_course: call.switchCourse }),
      });
    } catch (e) {
      onError?.(e);
      return false; // the hook shows the error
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
