import { Link } from "react-router-dom";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatClock, formatDateTime, formatDue, formatPhone } from "@/lib/leads-format";
import { DIRECTION_LABEL } from "@/lib/call-direction";
import { Recording } from "@/pages/calls/recording";
import type { ApiCall } from "@/types/calls-api";

/** Everything about one call. Every field shows, "—" when empty. */
export function CallPanel({ call, onClose }: { call: ApiCall | null; onClose: () => void }) {
  const fields: [string, React.ReactNode][] = call
    ? [
        ["Date and time", formatDateTime(call.call_timestamp)],
        ["Direction", DIRECTION_LABEL[call.direction]],
        [
          "Lead",
          <Link key="lead" to={`/leads/${call.lead}`} className="font-semibold hover:underline">
            {call.lead_name}
          </Link>,
        ],
        ["Phone", call.phone_number && formatPhone(call.phone_number)],
        ["Caller", call.caller],
        ["Logged by", call.created_by_name],
        ["Duration (MM:SS)", formatClock(call.duration_seconds).padStart(5, "0")],
        ["Outcome", call.outcome],
        ["Notes", call.notes],
        ["Next action", call.next_action],
        ["Next follow-up", call.next_followup_at && formatDue(call.next_followup_at)],
        ["Recording", (call.recording || call.recording_url) && <Recording key="recording" call={call} />],
      ]
    : [];
  return (
    <Sheet open={!!call} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Call details</SheetTitle>
          <SheetDescription>{call?.lead_reference_number ?? "—"}</SheetDescription>
        </SheetHeader>
        <SheetBody className="overflow-y-auto p-5">
          <dl className="space-y-4">
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted-foreground text-xs">{label}</dt>
                <dd className="mt-0.5 break-words whitespace-pre-wrap">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
