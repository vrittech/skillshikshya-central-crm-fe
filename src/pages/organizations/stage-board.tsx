import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useOrganizations } from "@/hooks/use-b2b";
import { formatDue, formatPhone, initialsOf, isOverdue, timeAgo } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { LeadListParams } from "@/services/leads.service";
import type { ApiLead, ApiLeadStatus } from "@/types/leads-api";
import { useChangeStage } from "./org-helpers";

const FIRST = 20;
const MORE = 20;
const DRAG_TYPE = "application/x-organization";

/** The organizations by stage, one column each. Drag a card to move it to another stage. */
export function StageBoard({
  base,
  stages,
  countOf,
}: {
  base: LeadListParams;
  stages: ApiLeadStatus[];
  countOf: (status: number | null) => number;
}) {
  const { can } = useRole();
  const change = useChangeStage();
  const canMove = can("leads.edit");

  if (stages.length === 0) {
    return <p className="text-muted-foreground p-8 text-center text-sm">Add stages in Settings to use the board.</p>;
  }

  return (
    <div className="flex gap-3 overflow-x-auto p-4">
      {stages.map((s) => (
        <StageColumn
          key={s.id}
          stage={s}
          base={base}
          count={countOf(s.id)}
          canMove={canMove}
          onDrop={(id, from) => {
            if (from !== s.id) change.mutate({ id, status: s.id });
          }}
        />
      ))}
    </div>
  );
}

function StageColumn({
  stage,
  base,
  count,
  canMove,
  onDrop,
}: {
  stage: ApiLeadStatus;
  base: LeadListParams;
  count: number;
  canMove: boolean;
  onDrop: (id: number, from: number | null) => void;
}) {
  const [shown, setShown] = useState(FIRST);
  const [over, setOver] = useState(false);
  const q = useOrganizations({ ...base, status: stage.id, page: 1, page_size: shown });
  const rows = q.data?.results ?? [];

  return (
    <section
      aria-label={stage.name}
      className={cn(
        "bg-muted/40 flex w-72 shrink-0 flex-col rounded-xl border transition-colors",
        over && "border-brand bg-brand-fixed-dim/15",
      )}
      onDragOver={(e) => {
        if (!canMove || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false);
        const raw = e.dataTransfer.getData(DRAG_TYPE);
        if (!raw) return;
        const { id, from } = JSON.parse(raw) as { id: number; from: number | null };
        onDrop(id, from);
      }}
    >
      <header className="flex items-center gap-2 border-b px-3 py-2.5">
        <span className="size-2 rounded-full" style={{ backgroundColor: stage.color }} />
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold">{stage.name}</h3>
        <span className="bg-card rounded-full px-1.5 text-xs tabular-nums">{count}</span>
      </header>
      <div className="flex max-h-[65dvh] min-h-24 flex-col gap-2 overflow-y-auto p-2">
        {q.isLoading && <Skeleton className="h-20 w-full rounded-lg" />}
        {rows.map((o) => (
          <OrganizationCard key={o.id} lead={o} draggable={canMove} />
        ))}
        {count > rows.length && !q.isLoading && (
          <Button size="sm" variant="ghost" loading={q.isFetching} onClick={() => setShown((n) => n + MORE)}>
            Show more
          </Button>
        )}
      </div>
    </section>
  );
}

function OrganizationCard({ lead, draggable }: { lead: ApiLead; draggable: boolean }) {
  const navigate = useNavigate();
  const due = lead.next_followup_at ?? undefined;
  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ id: lead.id, from: lead.status }));
        e.dataTransfer.effectAllowed = "move";
      }}
      onClick={() => navigate(`/leads/${lead.id}`)}
      className="bg-card hover:border-foreground/25 w-full cursor-pointer space-y-1.5 rounded-lg border p-3 text-left shadow-xs transition-colors"
    >
      <p className="text-sm leading-5 font-medium">{lead.full_name || lead.reference_number}</p>
      {(lead.sector_name || lead.address) && (
        <p className="text-muted-foreground truncate text-xs">{[lead.sector_name, lead.address].filter(Boolean).join(" · ")}</p>
      )}
      {(lead.first_contact || lead.phone) && (
        <p className="truncate text-xs">
          {lead.first_contact?.name ?? formatPhone(lead.phone)}
          {lead.first_contact?.designation && <span className="text-muted-foreground"> · {lead.first_contact.designation}</span>}
        </p>
      )}
      <div className="text-muted-foreground flex items-center justify-between gap-2 pt-0.5 text-xs">
        <span className={cn(isOverdue(due) && "text-destructive font-medium")}>
          {due ? formatDue(due) : lead.last_call_at ? `Called ${timeAgo(lead.last_call_at)} ago` : "No calls yet"}
        </span>
        {lead.assigned_counselor_name && (
          <span
            title={lead.assigned_counselor_name}
            className="bg-muted text-foreground grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold"
          >
            {initialsOf(lead.assigned_counselor_name)}
          </span>
        )}
      </div>
    </button>
  );
}
