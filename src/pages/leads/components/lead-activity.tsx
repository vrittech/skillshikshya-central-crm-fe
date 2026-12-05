import { StickyNote } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLeadTimeline } from "@/hooks/use-voice-notes";
import { formatDateTime } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { ICONS, TONES } from "./timeline-kinds";
import { CallRecordingPlayer, VoiceNotePlayer } from "./voice-notes";

/** The newest few items of the lead's activity, for the side panel. */
export function RecentActivity({ leadId, limit = 6 }: { leadId: number; limit?: number }) {
  const { data, isLoading } = useLeadTimeline(leadId);
  if (isLoading) return <Skeleton className="h-32 w-full rounded-lg" />;
  const items = (data ?? []).slice(0, limit);
  if (items.length === 0) return <p className="text-muted-foreground text-sm">No activity yet</p>;

  return (
    <ol className="space-y-3">
      {items.map((i) => {
        const Icon = ICONS[i.kind] ?? StickyNote;
        return (
          <li key={i.id} className="flex gap-3">
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full",
                TONES[i.kind] ?? "bg-muted text-muted-foreground",
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium">
                {i.title}
                {i.course && <span className="text-muted-foreground font-normal"> · {i.course}</span>}
              </p>
              {i.detail && <p className="text-muted-foreground line-clamp-2 text-sm">{i.detail}</p>}
              {i.voice_note != null && <VoiceNotePlayer leadId={leadId} id={i.voice_note} seconds={i.duration_seconds} />}
              {i.call_recording != null && (
                <CallRecordingPlayer leadId={leadId} callId={i.call_recording} />
              )}
              <p className="text-muted-foreground text-xs">{[i.by, formatDateTime(i.at)].filter(Boolean).join(" · ")}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
