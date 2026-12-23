import { StickyNote } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLeadTimeline } from "@/hooks/use-voice-notes";
import { changeText } from "@/lib/history-format";
import { formatDateTime, formatDue, formatDuration, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { ApiTimelineItem, ApiTimelineKind } from "@/types/leads-api";
import { SentEmailDialog } from "./sent-email-dialog";
import { ICONS, TONES } from "./timeline-kinds";
import { CallRecordingPlayer, VoiceNotePlayer } from "./voice-notes";

const KINDS: { value: ApiTimelineKind; label: string }[] = [
  { value: "enquiry", label: "Enquiries" },
  { value: "call", label: "Calls" },
  { value: "email", label: "Emails" },
  { value: "contact", label: "Contact people" },
  { value: "visit", label: "Visits" },
  { value: "training", label: "Trainings" },
  { value: "task", label: "Tasks" },
  { value: "note", label: "Notes" },
  { value: "follow_up", label: "Follow-ups" },
  { value: "voice_note", label: "Voice notes" },
  { value: "enrollment", label: "Enrollments" },
  { value: "batch", label: "Batches" },
  { value: "otj", label: "OTJ" },
  { value: "money", label: "Money" },
  { value: "teams", label: "Teams" },
  { value: "reminder", label: "Reminders" },
  { value: "document", label: "Documents" },
  { value: "lead", label: "Lead" },
];

function hasChanges(i: ApiTimelineItem) {
  return Object.keys(i.before ?? {}).length > 0 || Object.keys(i.after ?? {}).length > 0;
}

/** A save of the lead's or the student's form: every field changed, old and new. */
function isEdit(i: ApiTimelineItem) {
  return i.id.startsWith("lead-edit-");
}

function EditedFields({ before, after }: { before: Record<string, unknown>; after: Record<string, unknown> }) {
  const shown = (v: unknown) => (v == null || v === "" ? "—" : String(v));
  return (
    <ul className="text-muted-foreground space-y-0.5 text-xs">
      {Object.keys(after).map((field) => (
        <li key={field} className="line-clamp-2">
          <span className="text-foreground font-medium">{field}:</span> {shown(before[field])} → {shown(after[field])}
        </li>
      ))}
    </ul>
  );
}

function Row({
  leadId,
  item: i,
  last,
  onOpenEmail,
}: {
  leadId: number;
  item: ApiTimelineItem;
  last: boolean;
  onOpenEmail: (id: number) => void;
}) {
  const Icon = ICONS[i.kind] ?? StickyNote;
  const tone = TONES[i.kind] ?? "bg-muted text-muted-foreground";
  const due = i.kind === "follow_up" ? (i.after?.due as string | undefined) : undefined;
  const facts = [
    i.amount != null && formatNPR(Number(i.amount)),
    i.kind === "call" && i.duration_seconds ? formatDuration(i.duration_seconds) : null,
    due && `Due ${formatDue(due)}`,
  ].filter(Boolean);

  return (
    <li className="relative flex gap-3 pb-5">
      {!last && <span className="bg-border absolute top-9 left-[15px] h-full w-px" />}
      <span className={cn("z-10 flex size-8 shrink-0 items-center justify-center rounded-full", tone)}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-1 pt-0.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="text-sm font-medium">
            {i.title}
            {i.course && (
              <span className="text-muted-foreground font-normal">
                {" · "}
                {i.enrollment != null ? (
                  <Link to={`/enrollments/${i.enrollment}`} className="hover:text-foreground hover:underline">
                    {i.course}
                  </Link>
                ) : (
                  i.course
                )}
              </span>
            )}
          </p>
          <time className="text-muted-foreground shrink-0 text-xs">{formatDateTime(i.at)}</time>
        </div>
        {facts.length > 0 && <p className="text-sm">{facts.join(" · ")}</p>}
        {i.detail && <p className="text-muted-foreground text-sm">{i.detail}</p>}
        {isEdit(i) ? (
          <EditedFields before={i.before ?? {}} after={i.after ?? {}} />
        ) : i.kind === "visit" && Object.keys(i.before ?? {}).length === 0 ? (
          // A visit as it was added: what it was, not "— → …". The date is the item's time.
          <p className="text-muted-foreground text-xs">
            {Object.entries(i.after ?? {})
              .filter(([key, v]) => key !== "Date" && v != null && v !== "")
              .map(([key, v]) => `${key}: ${String(v)}`)
              .join(" · ")}
          </p>
        ) : (
          i.kind !== "follow_up" &&
          hasChanges(i) && <p className="text-muted-foreground text-xs">{changeText(i.before ?? {}, i.after ?? {})}</p>
        )}
        {i.voice_note != null && (
          <VoiceNotePlayer leadId={leadId} id={i.voice_note} seconds={i.duration_seconds} />
        )}
        {i.call_recording != null && (
          <CallRecordingPlayer leadId={leadId} callId={i.call_recording} />
        )}
        {i.email != null && (
          <Button size="sm" variant="outline" className="h-7" onClick={() => onOpenEmail(i.email as number)}>
            View email
          </Button>
        )}
        {/* "Narayan took over the follow-up…" already says who. */}
        {i.by && !i.title.startsWith(i.by) && <p className="text-muted-foreground text-xs">By {i.by}</p>}
      </div>
    </li>
  );
}

/** Everything about the lead in one list, newest first, with one kind at a time if picked. */
export function LeadTimeline({ leadId }: { leadId: number }) {
  const { data, isLoading } = useLeadTimeline(leadId);
  const [kind, setKind] = useState<ApiTimelineKind | "all">("all");
  const [emailId, setEmailId] = useState<number | null>(null);
  const items = data ?? [];
  const present = KINDS.filter((k) => items.some((i) => i.kind === k.value));
  const shown = kind === "all" ? items : items.filter((i) => i.kind === kind);

  if (isLoading) return <Skeleton className="h-40 w-full rounded-xl" />;

  return (
    <div className="space-y-5">
      {present.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {[{ value: "all" as const, label: "All" }, ...present].map((k) => (
            <button
              key={k.value}
              type="button"
              aria-pressed={kind === k.value}
              onClick={() => setKind(k.value)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                kind === k.value
                  ? "border-foreground bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {k.label}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-muted-foreground py-12 text-center text-sm">No activity yet.</p>
      ) : (
        <ol className="relative">
          {shown.map((i, n) => (
            <Row key={i.id} leadId={leadId} item={i} last={n === shown.length - 1} onOpenEmail={setEmailId} />
          ))}
        </ol>
      )}
      <SentEmailDialog leadId={leadId} emailId={emailId} onClose={() => setEmailId(null)} />
    </div>
  );
}
