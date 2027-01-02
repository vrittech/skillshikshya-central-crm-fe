import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall } from "@/types/calls-api";

export function Recording({ call }: { call: ApiCall }) {
  if (!call.recording && !call.recording_url) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {call.recording && (
        <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
      )}
      {call.recording_url && (
        <a href={call.recording_url} target="_blank" rel="noreferrer" className="underline">
          Open link
        </a>
      )}
    </span>
  );
}
