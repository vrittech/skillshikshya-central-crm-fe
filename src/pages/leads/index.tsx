import { ChevronDown, ChevronLeft, ChevronRight, Download, Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isOrigin } from "@/lib/lead-origin";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import {
  useLeadPriorities,
  useLeadSources,
  useLeadStatuses,
} from "@/hooks/use-lead-config";
import {
  buildApiParams,
  useBulkAssignLeads,
  useBulkDeleteLeads,
  useLeadCount,
  useLeadSummary,
  useLeadsList,
  tabParams,
} from "@/hooks/use-leads";
import { useUsers } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { leadsService } from "@/services/leads.service";
import type { LeadListItem } from "@/types/leads";
import type { ApiLeadFileType } from "@/types/leads-api";
import { ACTIVITY_ORDERING, useActivityView } from "./components/activity-view";
import { LeadActionDialogs, type LeadAction } from "./components/lead-action-dialogs";
import {
  DEFAULT_FILTERS,
  LeadFilters,
  type LeadFilterOptions,
  type LeadFilterState,
} from "./components/lead-filters";
import { LeadImportDialog } from "./components/lead-import-dialog";
import { LeadSummaryCards } from "./components/lead-summary-cards";
import { LeadSidePanel } from "./components/lead-side-panel";
import { LeadTable, type LeadTab } from "./components/lead-table";
import { QuickAddLeadDialog } from "./components/quick-add-lead-dialog";

const TABS: { key: LeadTab; label: string }[] = [
  { key: "new", label: "New" },
  { key: "responded", label: "Responded" },
  { key: "not_interested", label: "Not interested" },
  { key: "next_batch", label: "Interested in next batch" },
  { key: "dead", label: "Dead leads" },
];
const isTab = (v: string | null): v is LeadTab => TABS.some((t) => t.key === v);

export default function LeadsPage() {
  const navigate = useNavigate();
  const { can } = useRole();

  // New: leads nobody has called, set a follow-up for or added an enquiry to yet.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: LeadTab = isTab(tabParam) ? tabParam : "new";
  // ?origin=walk_in (from the dashboard cards) opens the list on those leads.
  const [filters, setFilters] = useState<LeadFilterState>(() => {
    const origin = searchParams.get("origin");
    return isOrigin(origin) ? { ...DEFAULT_FILTERS, origin } : DEFAULT_FILTERS;
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [action, setAction] = useState<LeadAction>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkAssignTo, setBulkAssignTo] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [panelId, setPanelId] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Options for the filter dropdowns.
  const statusesQ = useLeadStatuses();
  const sourcesQ = useLeadSources();
  const prioritiesQ = useLeadPriorities();
  const coursesQ = useCourses(1, 100, "");
  const usersQ = useUsers(1, 100, "", true);

  const options: LeadFilterOptions = useMemo(
    () => ({
      statuses: (statusesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      sources: (sourcesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      priorities: (prioritiesQ.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })),
      courses: (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
      counselors: (usersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name })),
    }),
    [statusesQ.data, sourcesQ.data, prioritiesQ.data, coursesQ.data, usersQ.data],
  );

  // Responded: newest first by the Last activity column (Call or Other).
  const [view, pickView] = useActivityView();
  // Not interested / next batch: the newest moved first.
  const ordering =
    tab === "responded"
      ? ACTIVITY_ORDERING[view]
      : tab === "not_interested" || tab === "next_batch"
        ? "-parked_at"
        : "-created_at";
  // What each person sees is decided by the backend.
  const { items, count, isLoading } = useLeadsList(filters, page, pageSize, ordering, tab);
  // The other tabs' counts; the open tab's comes with its list.
  const newCount = useLeadCount(filters, "new", tab !== "new");
  const respondedCount = useLeadCount(filters, "responded", tab !== "responded");
  const notInterestedCount = useLeadCount(filters, "not_interested", tab !== "not_interested");
  const nextBatchCount = useLeadCount(filters, "next_batch", tab !== "next_batch");
  const deadCount = useLeadCount(filters, "dead", tab !== "dead");
  const openCount = isLoading ? undefined : count;
  const tabCounts: Record<LeadTab, number | undefined> = {
    new: tab === "new" ? openCount : newCount,
    responded: tab === "responded" ? openCount : respondedCount,
    not_interested: tab === "not_interested" ? openCount : notInterestedCount,
    next_batch: tab === "next_batch" ? openCount : nextBatchCount,
    dead: tab === "dead" ? openCount : deadCount,
  };

  function changeTab(next: LeadTab) {
    if (next === tab) return;
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === "new") params.delete("tab");
        else params.set("tab", next);
        return params;
      },
      { replace: true },
    );
    setPage(1);
    setSelected(new Set());
  }
  const summaryQ = useLeadSummary();
  const bulkDelete = useBulkDeleteLeads();
  const bulkAssign = useBulkAssignLeads();

  // Selected rows that carry a backend id — only these can be mutated server-side.
  const selectedApiIds = useMemo(
    () => items.filter((l) => selected.has(l.id) && l.apiId != null).map((l) => l.apiId as number),
    [items, selected],
  );

  function confirmBulkDelete() {
    bulkDelete.mutate(selectedApiIds, {
      onSuccess: () => {
        setSelected(new Set());
        setBulkDeleteOpen(false);
      },
    });
  }

  function confirmBulkAssign() {
    if (!bulkAssignTo) return;
    bulkAssign.mutate(
      { ids: selectedApiIds, counselorId: Number(bulkAssignTo) },
      {
        onSuccess: () => {
          setSelected(new Set());
          setBulkAssignOpen(false);
          setBulkAssignTo("");
        },
      },
    );
  }

  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;

  function updateFilters(next: LeadFilterState) {
    setFilters(next);
    setPage(1);
  }
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleAll() {
    setSelected((prev) => {
      if (items.every((l) => prev.has(l.id))) {
        const next = new Set(prev);
        items.forEach((l) => next.delete(l.id));
        return next;
      }
      const next = new Set(prev);
      items.forEach((l) => next.add(l.id));
      return next;
    });
  }

  /** Downloads the leads the filters show, or only the selected ones (`ids`). */
  async function exportLeads(fileType: ApiLeadFileType, ids?: number[]) {
    setExporting(true);
    try {
      await leadsService.exportLeads(
        {
          ...buildApiParams(filters, 1, pageSize, "-created_at"),
          ...tabParams(tab),
        },
        fileType,
        ids,
      );
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export the leads"));
    } finally {
      setExporting(false);
    }
  }

  function startImport() {
    setImportOpen(true);
  }

  const activeLead: LeadListItem | null = actionId
    ? items.find((l) => l.id === actionId) ?? null
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Leads</h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            Manage inquiries, assignments, follow-ups, and enrollment progress.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {can("leads.import") && (
            <Button variant="outline" onClick={startImport}>
              <Upload /> Import
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button loading={exporting} variant="outline" disabled={exporting}>
                <Download /> Export <ChevronDown className="opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void exportLeads("csv")}>CSV</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void exportLeads("xlsx")}>Excel</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {can("recycle_bin.view") && (
            <Button variant="outline" onClick={() => navigate("/leads/recycle-bin")}>
              <Trash2 /> Recycle bin
            </Button>
          )}
          {can("leads.create") && (
            <Button variant="brand" onClick={() => setQuickAddOpen(true)}>
              <Plus /> New lead
            </Button>
          )}
        </div>
      </div>

      <LeadSummaryCards summary={summaryQ.data} />

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex gap-1 border-b px-4" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => changeTab(t.key)}
              className={cn(
                "-mb-px flex cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors",
                tab === t.key
                  ? "border-primary text-foreground"
                  : "text-muted-foreground hover:text-foreground border-transparent",
              )}
            >
              {t.label}
              {tabCounts[t.key] != null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    tab === t.key ? "bg-primary-100 text-primary-700" : "bg-muted",
                  )}
                >
                  {tabCounts[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="border-b p-4">
          <LeadFilters value={filters} onChange={updateFilters} options={options} />
        </div>

        {selected.size > 0 && (
          <div className="bg-brand-fixed-dim/15 flex items-center justify-between border-b px-4 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              {can("leads.assign") && (
                <Button loading={bulkAssign.isPending}
                  size="sm"
                  variant="outline"
                  disabled={selectedApiIds.length === 0 || bulkAssign.isPending}
                  onClick={() => setBulkAssignOpen(true)}
                >
                  Assign
                </Button>
              )}
              {can("leads.delete") && (
                <Button loading={bulkDelete.isPending}
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  disabled={selectedApiIds.length === 0 || bulkDelete.isPending}
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  Delete
                </Button>
              )}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" disabled={selectedApiIds.length === 0 || exporting}>
                    <Download /> Export <ChevronDown className="opacity-60" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void exportLeads("csv", selectedApiIds)}>CSV</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void exportLeads("xlsx", selectedApiIds)}>Excel</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                Clear
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : (
          <LeadTable
            leads={items}
            tab={tab}
            selected={selected}
            openId={panelOpen ? panelId : null}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onOpen={(id) => {
              setPanelId(id);
              setPanelOpen(true);
            }}
            onAction={(a, id) => {
              setActionId(id);
              setAction(a);
            }}
            view={view}
            onView={(v) => {
              pickView(v);
              setPage(1);
            }}
            can={{
              edit: can("leads.edit"),
              delete: can("leads.delete"),
              assign: can("leads.assign"),
              logActivity: can("leads.log_activity"),
              convert: can("enrollment.create") || can("enrollment.manage"),
              pay: can("payment.record"),
            }}
          />
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">
              {count === 0
                ? "No leads"
                : `Showing ${start + 1}–${Math.min(start + pageSize, count)} of ${count} leads`}
            </span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-[4.5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[25, 50, 100].map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft /> Previous
            </Button>
            <span className="text-muted-foreground px-3 text-sm">
              Page {currentPage} of {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight />
            </Button>
          </div>
        </div>
      </div>

      <LeadSidePanel
        leadId={panelId}
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        onAction={(a, id) => {
          setActionId(id);
          setAction(a);
        }}
      />

      <LeadActionDialogs
        action={action}
        lead={activeLead}
        onClose={() => {
          setAction(null);
          setActionId(null);
        }}
        onDeleted={() => {
          if (actionId === panelId) setPanelOpen(false);
        }}
      />

      <Dialog open={bulkAssignOpen} onOpenChange={setBulkAssignOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Assign {selectedApiIds.length} lead{selectedApiIds.length === 1 ? "" : "s"}
            </DialogTitle>
            <DialogDescription>Choose the counselor to own the selected leads.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 py-2">
            <Label required>Counselor</Label>
            <Select value={bulkAssignTo} onValueChange={setBulkAssignTo}>
              <SelectTrigger>
                <SelectValue placeholder="Select counselor" />
              </SelectTrigger>
              <SelectContent>
                {options.counselors.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selected.size > selectedApiIds.length && (
              <p className="text-muted-foreground text-xs">
                {selected.size - selectedApiIds.length} selected row(s) have no saved record yet and
                will be skipped.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkAssignOpen(false)} disabled={bulkAssign.isPending}>
              Cancel
            </Button>
            <Button loading={bulkAssign.isPending}
              variant="brand"
              onClick={confirmBulkAssign}
              disabled={!bulkAssignTo || selectedApiIds.length === 0 || bulkAssign.isPending}
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selectedApiIds.length} lead{selectedApiIds.length === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This moves the selected leads to the recycle bin (soft delete). They can be restored
              or permanently purged by an administrator.
              {selected.size > selectedApiIds.length && (
                <>
                  {" "}
                  {selected.size - selectedApiIds.length} selected row(s) have no saved record yet and
                  will be skipped.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDelete.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                confirmBulkDelete();
              }}
              disabled={selectedApiIds.length === 0 || bulkDelete.isPending}
            >
              {bulkDelete.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <LeadImportDialog open={importOpen} onClose={() => setImportOpen(false)} options={options} />
      <QuickAddLeadDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
    </div>
  );
}
