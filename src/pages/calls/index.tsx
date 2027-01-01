import { isAxiosError } from "axios";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ListPager } from "@/components/list-pager";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { useRole } from "@/context/role";
import { useCalls } from "@/hooks/use-calls";
import { apiFilters, type CallView } from "@/lib/call-filters";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import type { ApiCall, CallsListParams } from "@/types/calls-api";
import { CallDetailSheet } from "./call-detail-sheet";
import { CallFiltersBar } from "./call-filters-bar";
import { CallsSummaryCards } from "./calls-summary";
import { CallsTable } from "./calls-table";
import { ExportCallsButton } from "./export-calls-button";
import { useCallView } from "./use-call-view";

const PAGE_SIZE = 20;

function emptyText(view: CallView, filtered: boolean) {
  if (view.from && view.to && view.from > view.to) return "The From date is after the To date.";
  return filtered ? "No calls match these filters." : "No calls yet. Calls you log will show here.";
}

export default function CallsPage() {
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const [openCall, setOpenCall] = useState<ApiCall | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const { view, change, clearFilters, searchText, setSearchText } = useCallView();

  const filters = useMemo(() => apiFilters(view), [view]);
  const filtered = Object.values(filters).some((value) => value !== undefined);
  const listed: CallsListParams = { ...filters, ordering: view.sort };
  const list = useCalls({ ...listed, page: view.page, page_size: PAGE_SIZE });
  const calls = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  // An old link can ask for a page that is no longer there.
  const pageGone = view.page > 1 && isAxiosError(list.error) && list.error.response?.status === 404;
  useEffect(() => {
    if (pageGone) change({ page: 1 });
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can("leads.export") && <ExportCallsButton params={listed} disabled={count === 0} />}
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> Add call
            </Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallDetailSheet call={openCall} open={panelOpen} onClose={() => setPanelOpen(false)} />

      <CallsSummaryCards filters={filters} />

      <div className="bg-card overflow-hidden rounded-lg border">
        <CallFiltersBar
          view={view}
          onChange={change}
          searchText={searchText}
          onSearchText={setSearchText}
          loggedByName={calls.find((call) => String(call.created_by) === view.by)?.created_by_name ?? undefined}
          filtered={filtered || searchText !== ""}
          onClear={clearFilters}
        />
        {list.isError && !list.data && !pageGone ? (
          <ErrorState className="m-4" title="Couldn't load the calls." onRetry={() => void list.refetch()} />
        ) : (
          <>
            <CallsTable
              calls={calls}
              loading={list.isLoading || pageGone}
              stale={list.isPlaceholderData}
              empty={emptyText(view, filtered)}
              sort={view.sort}
              onSort={(sort) => change({ sort })}
              onOpen={(call) => {
                setOpenCall(call);
                setPanelOpen(true);
              }}
            />
            {count > 0 && (
              <ListPager
                page={view.page}
                pageSize={PAGE_SIZE}
                count={count}
                noun="calls"
                onPage={(page) => change({ page })}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
