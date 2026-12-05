import type { RecordedAudio } from "@/components/voice-recorder";
import { useAuth } from "@/context/auth";
import { useAddCall, useUploadCallRecording } from "@/hooks/use-leads";
import { fileSeconds } from "@/lib/audio-waveform";
import { followUpIso } from "@/lib/leads-format";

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
  direction: "outbound" | "inbound";
  /** The lead status picked as the outcome (its id), or empty. */
  outcome: string;
  /** Minutes, as typed ("0.5" for 30 seconds). */
  duration: string;
  recording: CallRecording;
  /** When the call was made; empty means now. */
  callDate?: string;
  callTime?: string;
  notes: string;
  nextDate: string;
  nextTime: string;
  nextAction: string;
}

export const EMPTY_CALL: CallDraft = {
  direction: "outbound",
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
  const addCall = useAddCall(lead?.apiId);
  const uploadRecording = useUploadCallRecording(lead?.apiId);

  async function log(call: CallDraft): Promise<boolean> {
    if (lead?.apiId == null) return false;
    const seconds = call.duration ? Math.round(Number(call.duration) * 60) : 0;
    let saved;
    try {
      saved = await addCall.mutateAsync({
        call_timestamp: call.callDate ? followUpIso(call.callDate, call.callTime || "12:00") : new Date().toISOString(),
        caller: user?.id ?? null,
        direction: call.direction,
        status: call.outcome ? Number(call.outcome) : null,
        duration_seconds: seconds,
        notes: call.notes.trim() || null,
        next_followup_at: call.nextDate ? followUpIso(call.nextDate, call.nextTime) : null,
        next_action: call.nextAction.trim() || null,
        phone_number: lead.primaryPhone ?? null,
      });
    } catch {
      return false; // the hook shows the error
    }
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
