import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, UserPlus } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/context/workspace";
import { apiErrorMessage } from "@/lib/api";
import { formatPhone, initialsOf, timeAgo } from "@/lib/leads-format";
import { newLeadsService } from "@/services/new-leads.service";

const KEY = ["my-new-leads"];

/**
 * Leads someone else gave you. It stays on the dashboard until you press
 * "Got it", so an assignment is never missed.
 */
export function NewLeadsBanner() {
  const queryClient = useQueryClient();
  const { workspaces } = useWorkspace();
  const { data } = useQuery({
    queryKey: KEY,
    queryFn: newLeadsService.mine,
    refetchInterval: 60_000,
  });
  const gotIt = useMutation({
    mutationFn: (ids: number[]) => newLeadsService.gotIt(ids),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
    onError: (err) => toast.error(apiErrorMessage(err, "Could not save")),
  });

  if (!data?.count) return null;
  const more = data.count - data.results.length;

  return (
    <section
      aria-label="New leads assigned to you"
      className="border-brand/30 bg-brand-fixed-dim/15 rounded-xl border p-4 md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="bg-brand flex size-9 shrink-0 items-center justify-center rounded-full text-white">
            <UserPlus className="size-4" />
          </span>
          <h2 className="text-base font-semibold">
            {data.count === 1 ? "New lead assigned to you" : `${data.count} new leads assigned to you`}
          </h2>
        </div>
        <Button loading={gotIt.isPending} onClick={() => gotIt.mutate(data.ids)}>
          <Check /> Got it
        </Button>
      </div>
      <ul className="mt-3 max-h-80 divide-y overflow-y-auto">
        {data.results.map((lead) => (
          <li key={lead.id}>
            <Link
              to={`/leads/${lead.id}?workspace=${lead.workspace}`}
              className="hover:bg-accent/60 -mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors"
            >
              <span className="bg-brand-fixed-dim/30 text-brand-container dark:text-brand-fixed flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                {initialsOf(lead.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{lead.name}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {[formatPhone(lead.phone), lead.course, lead.source, workspaces.length > 1 && lead.workspace_name]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">{timeAgo(lead.assigned_at ?? undefined)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-muted-foreground mt-2 text-xs">+{more} more</p>}
    </section>
  );
}
