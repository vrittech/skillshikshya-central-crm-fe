import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { cn } from "@/lib/utils";
import type { ApiLead } from "@/types/leads-api";
import { useChangeStage } from "./org-helpers";

/** A stage as a coloured pill. */
export function StagePill({ name, color, className }: { name?: string | null; color?: string | null; className?: string }) {
  if (!name) return <span className="text-muted-foreground text-xs">No stage</span>;
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)}
      style={{ borderColor: `${color}55`, backgroundColor: `${color}14`, color: color ?? undefined }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: color ?? undefined }} />
      {name}
    </span>
  );
}

/** The stage, as a pill that opens the list of stages. */
export function StageSelect({ lead, disabled }: { lead: ApiLead; disabled?: boolean }) {
  const statusesQ = useLeadStatuses();
  const change = useChangeStage();
  const stages = (statusesQ.data?.results ?? []).filter((s) => s.is_active || s.id === lead.status);
  const current = stages.find((s) => s.id === lead.status);
  return (
    <Select
      value={lead.status != null ? String(lead.status) : ""}
      disabled={disabled || change.isPending}
      onValueChange={(v) => change.mutate({ id: lead.id, status: Number(v) })}
    >
      <SelectTrigger
        aria-label="Stage"
        className="h-auto w-auto gap-1 border-0 bg-transparent p-0 shadow-none focus-visible:ring-2 [&>svg]:size-3.5"
        onClick={(e) => e.stopPropagation()}
      >
        <StagePill name={current?.name ?? lead.status_name} color={current?.color ?? lead.status_color} />
      </SelectTrigger>
      <SelectContent onClick={(e) => e.stopPropagation()}>
        {stages.map((s) => (
          <SelectItem key={s.id} value={String(s.id)}>
            <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
            {s.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
