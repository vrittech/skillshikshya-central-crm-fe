import { MessageCircle, PhoneIncoming, PhoneOutgoing, PlayCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall, CallDirection } from "@/types/calls-api";

/* Pieces of a call, shown the same in the table and the side panel. */

const DIRECTIONS: Record<CallDirection, { label: string; icon: LucideIcon; tone: string }> = {
  outbound: { label: "Outbound", icon: PhoneOutgoing, tone: "text-brand" },
  inbound: { label: "Inbound", icon: PhoneIncoming, tone: "text-emerald-600" },
  whatsapp: { label: "WhatsApp call", icon: MessageCircle, tone: "text-emerald-600" },
};

export function Direction({ direction }: { direction: CallDirection }) {
  const { label, icon: Icon, tone } = DIRECTIONS[direction];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className={cn("size-4", tone)} />
      {label}
    </span>
  );
}

/** A player for an uploaded recording, a link for one kept elsewhere. */
export function Recording({ call }: { call: ApiCall }) {
  if (!call.recording && !call.recording_url) return "—";
  return (
    <span className="inline-flex items-center gap-2">
      {call.recording && (
        <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
      )}
      {call.recording_url && (
        <a
          href={call.recording_url}
          target="_blank"
          rel="noreferrer"
          className="text-brand inline-flex items-center gap-1 hover:underline"
        >
          <PlayCircle className="size-4" /> Listen
        </a>
      )}
    </span>
  );
}
