import { Link } from "react-router-dom";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatPhone } from "@/lib/leads-format";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall } from "@/types/calls-api";
import { formatCallDate } from "./format-call-date";

export function CallDetailsSheet({ call, onClose }: { call: ApiCall | null; onClose: () => void }) {
  const fields = call ? [
    ["Date and time (NPT)", formatCallDate(call.call_timestamp)],
    ["Direction", call.direction],
    ["Lead", <Link key="lead" className="font-medium hover:underline" to={`/leads/${call.lead}`} onClick={onClose}>{call.lead_name}</Link>],
    ["Reference", call.lead_reference_number],
    ["Phone", call.phone_number ? formatPhone(call.phone_number) : null],
    ["Caller", call.caller], ["Logged by", call.created_by_name],
    ["Duration", call.duration_formatted ?? `${Math.floor(call.duration_seconds / 60).toString().padStart(2, "0")}:${(call.duration_seconds % 60).toString().padStart(2, "0")}`],
    ["Outcome", call.outcome ? <OutcomeBadge key="outcome" outcome={call.outcome} /> : null],
    ["Notes", call.notes], ["Next action", call.next_action],
    ["Next follow-up", call.next_followup_at ? formatCallDate(call.next_followup_at) : null],
    ["Recording", call.recording ? <CallRecordingPlayer key="recording" leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} /> : call.recording_url ? <a key="recording" className="underline" href={call.recording_url} target="_blank" rel="noreferrer">Open recording</a> : null],
  ] : [];
  return (
    <Sheet open={call !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent>
        <SheetHeader><SheetTitle>Call details</SheetTitle><SheetDescription>Call #{call?.id}</SheetDescription></SheetHeader>
        <SheetBody><dl className="space-y-4">{fields.map(([label, value]) => (
          <div key={String(label)}><dt className="text-muted-foreground text-xs">{label}</dt><dd className="mt-1 whitespace-pre-wrap break-words">{value || "—"}</dd></div>
        ))}</dl></SheetBody>
      </SheetContent>
    </Sheet>
  );
}
