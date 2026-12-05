import { useInfiniteQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, Loader2, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sourceHooks, useReassignSource } from "@/hooks/use-lead-config";
import { leadSourcesService, type SourceMove } from "@/services/lead-config.service";
import type { ApiLeadSource } from "@/types/leads-api";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 100;
/** Radix Select has no empty value, so "no source" travels as this token. */
const NONE = "none";

type Target = number | null;

function toTarget(value: string): Target {
  return value === NONE ? null : Number(value);
}

function toValue(target: Target | undefined): string {
  if (target === undefined) return "";
  return target === null ? NONE : String(target);
}

function leadLabel(lead: { full_name: string; username: string | null; phone: string | null; reference_number: string | null }) {
  return lead.full_name || lead.username || lead.phone || lead.reference_number || "Unnamed lead";
}

/**
 * Deleting a lead source that leads still hold.
 *
 * The backend refuses while any lead points at the source, so the dialog lists
 * those leads, lets the user send them to another source — all of them at once,
 * or one by one — and then deletes the source in the same step.
 */
export function SourceDeleteDialog({
  source,
  sources,
  onClose,
}: {
  source: ApiLeadSource | null;
  /** Every source, so the user can pick where the leads go. */
  sources: ApiLeadSource[];
  onClose: () => void;
}) {
  const open = source != null;
  const [expanded, setExpanded] = useState(false);
  const [bulk, setBulk] = useState<Target | undefined>(undefined);
  const [overrides, setOverrides] = useState<Record<number, Target>>({});

  const remove = sourceHooks.useRemove();
  const reassign = useReassignSource();

  // A fresh dialog each time one is opened.
  useEffect(() => {
    if (open) {
      setExpanded(false);
      setBulk(undefined);
      setOverrides({});
    }
  }, [open, source?.id]);

  const leadsQ = useInfiniteQuery({
    queryKey: ["lead-sources", source?.id, "leads"],
    enabled: open,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      leadSourcesService.leads(source!.id, { page: pageParam, page_size: PAGE_SIZE }),
    getNextPageParam: (last, pages) =>
      pages.flatMap((p) => p.results).length < last.count ? pages.length + 1 : undefined,
  });

  const leads = useMemo(
    () => (leadsQ.data?.pages ?? []).flatMap((p) => p.results),
    [leadsQ.data],
  );
  const total = leadsQ.data?.pages[0]?.count ?? 0;
  const inUse = total > 0;

  // Where the leads go: the bulk choice, unless this lead has its own.
  const targets = sources.filter((s) => s.id !== source?.id);
  // Every lead loaded and given its own source needs no bulk choice.
  const allCovered =
    inUse && leads.length === total && leads.every((lead) => lead.id in overrides);
  const needsChoice = inUse && bulk === undefined && !allCovered;
  const busy = reassign.isPending || remove.isPending || leadsQ.isLoading;

  function targetFor(leadId: number): Target | undefined {
    return leadId in overrides ? overrides[leadId] : bulk;
  }

  async function submit() {
    if (!source || busy || needsChoice) return;
    try {
      if (inUse) {
        const moves: SourceMove[] = Object.entries(overrides).map(([lead, to]) => ({
          lead: Number(lead),
          to,
        }));
        // `to` carries the leads with no choice of their own, including any
        // page of the list the user never opened.
        await reassign.mutateAsync({
          id: source.id,
          payload: bulk === undefined ? { moves } : { to: bulk, moves },
        });
      }
      remove.mutate(source.id, { onSuccess: onClose });
    } catch {
      // useReassignSource already explains the failure in a toast.
    }
  }

  const movedLabel = inUse
    ? `Move ${total} lead${total === 1 ? "" : "s"} & delete`
    : "Delete source";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Delete &quot;{source?.name}&quot;?</DialogTitle>
          <DialogDescription>
            {inUse
              ? "Leads still point at this source. Choose where they go — the source is deleted once they have moved."
              : "No lead uses this source, so it can be removed from the CRM configuration."}
          </DialogDescription>
        </DialogHeader>

        {leadsQ.isLoading ? (
          <div className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
            <Loader2 className="size-4 animate-spin" /> Checking which leads use this source…
          </div>
        ) : inUse ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <p>
                <span className="font-semibold">{total}</span> lead{total === 1 ? "" : "s"} use this
                source. Moving them keeps their history — only the source changes.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bulk-target">Move these leads to</Label>
              <Select value={toValue(bulk)} onValueChange={(v) => setBulk(toTarget(v))}>
                <SelectTrigger id="bulk-target" className="w-full">
                  <SelectValue placeholder="Choose a source…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>No source</SelectItem>
                  {targets.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>
                      {s.name}
                      {s.is_active === false ? " (inactive)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                Applies to every lead below. Give a lead its own source in the list to send it
                somewhere else.
              </p>
            </div>

            <div className="rounded-lg border">
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="hover:bg-accent/60 flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors"
              >
                <span>
                  {expanded ? "Hide" : "Show"} the {total} lead{total === 1 ? "" : "s"} using this
                  source
                </span>
                <ChevronDown
                  className={cn("size-4 transition-transform", expanded && "rotate-180")}
                />
              </button>

              {expanded && (
                <div className="max-h-72 space-y-1 overflow-y-auto border-t p-2">
                  {leads.map((lead) => (
                    <div
                      key={lead.id}
                      className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {leadLabel(lead)}
                          {lead.is_deleted && (
                            <span className="text-muted-foreground ml-1.5 text-xs">(in bin)</span>
                          )}
                          {lead.is_archived && !lead.is_deleted && (
                            <span className="text-muted-foreground ml-1.5 text-xs">(archived)</span>
                          )}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {[lead.phone, lead.status_name, lead.assigned_counselor_name]
                            .filter(Boolean)
                            .join(" · ") || lead.reference_number}
                        </p>
                      </div>
                      <Select
                        value={toValue(targetFor(lead.id))}
                        onValueChange={(v) =>
                          setOverrides((o) => ({ ...o, [lead.id]: toTarget(v) }))
                        }
                      >
                        <SelectTrigger className="h-9 w-44 shrink-0 text-xs">
                          <SelectValue placeholder="Choose a source…" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>No source</SelectItem>
                          {targets.map((s) => (
                            <SelectItem key={s.id} value={String(s.id)}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}

                  {leadsQ.hasNextPage && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      disabled={leadsQ.isFetchingNextPage}
                      onClick={() => void leadsQ.fetchNextPage()}
                    >
                      {leadsQ.isFetchingNextPage ? (
                        <>
                          <Loader2 className="size-4 animate-spin" /> Loading…
                        </>
                      ) : (
                        `Show more (${total - leads.length} left)`
                      )}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="text-muted-foreground flex items-center gap-2 rounded-lg border p-3 text-sm">
            <ShieldCheck className="size-4 shrink-0 text-emerald-600" />
            No lead uses this source — deleting it changes nothing else.
          </div>
        )}

        <DialogFooter className="items-center">
          {needsChoice && (
            <p className="text-muted-foreground mr-auto text-xs">
              Pick where the leads go to enable deleting.
            </p>
          )}
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy || needsChoice}
            onClick={() => void submit()}
          >
            {reassign.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Moving leads…
              </>
            ) : remove.isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Deleting…
              </>
            ) : (
              movedLabel
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
