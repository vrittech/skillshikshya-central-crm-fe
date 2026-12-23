import { ArrowDownUp, ArrowRightLeft, ChevronDown, ChevronLeft, ChevronRight, Download, Mail, Plus, Trash2, Upload } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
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
import { useLeadActions } from "@/hooks/use-lead-actions";
import {
  buildApiParams,
  useBulkAssignLeads,
  useBulkDeleteLeads,
  useLead,
  useLeadCounts,
  useLeadSummary,
  useLeadsList,
  tabParams,
} from "@/hooks/use-leads";
import { useUsers } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { leadsService } from "@/services/leads.service";
import { otjPartnersService } from "@/services/otj.service";
import type { LeadListItem } from "@/types/leads";
import type { ApiLeadFileType } from "@/types/leads-api";
import {
  ACTIVITY_ORDERING,
  ANY_ACTIVITY_ORDERING,
  type LeadSort,
  useActivityView,
  useLeadSort,
} from "./components/activity-view";
import { LeadActionDialogs, type LeadAction, type LeadActionTarget } from "./components/lead-action-dialogs";
import { TransferDialog } from "./components/transfer-dialog";
import { EmailComposer } from "./components/email-composer";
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

const isTab = (v: string | null): v is LeadTab =>
  v === "new" || v === "responded" || v === "dead" || /^action-\d+$/.test(v ?? "");

export default function LeadsPage() {
  const navigate = useNavigate();
  const { can } = useRole();

  // New: leads nobody has called, set a follow-up for or added an enquiry to yet.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  // Every action switched on in Settings › Actions is a tab between Responded and Dead leads.
  const actionsQ = useLeadActions();
  const tabs: { key: LeadTab; label: string }[] = [
    { key: "new", label: "New" },
    { key: "responded", label: "Responded" },
    ...(actionsQ.data ?? [])
      .filter((a) => a.show_on_leads)
      .map((a) => ({ key: `action-${a.id}` as LeadTab, label: a.name })),
    { key: "dead", label: "Dead leads" },
  ];
  // Old links to the Not interested / next batch tabs open that action's tab.
  const oldTab = (actionsQ.data ?? []).find((a) => a.kind !== "" && a.kind === tabParam);
  const tab: LeadTab = oldTab ? `action-${oldTab.id}` : isTab(tabParam) ? tabParam : "new";
  const openAction = (actionsQ.data ?? []).find((a) => tab === `action-${a.id}`) ?? null;
  const setAside = openAction?.kind === "not_interested" || openAction?.kind === "next_batch";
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
  const [bulkEmailOpen, setBulkEmailOpen] = useState(false);
  const [bulkTransferOpen, setBulkTransferOpen] = useState(false);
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
  const otjPartnersQ = useQuery({
    queryKey: ["otj", "partners", "options"],
    queryFn: () => otjPartnersService.list({ page_size: 100 }),
    enabled: can("otj.partners.view"),
    staleTime: 5 * 60 * 1000,
  });

  const options: LeadFilterOptions = useMemo(
    () => ({
      statuses: (statusesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      sources: (sourcesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name })),
      priorities: (prioritiesQ.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })),
      courses: (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name })),
      counselors: (usersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name })),
      otjPartners: (otjPartnersQ.data?.results ?? []).map((p) => ({ value: String(p.id), label: p.name })),
    }),
    [statusesQ.data, sourcesQ.data, prioritiesQ.data, coursesQ.data, usersQ.data, otjPartnersQ.data],
  );

  // Responded: the Last activity column shows the last call or the last other change.
  const [view, pickView] = useActivityView();
  // Each tab sorts newest first (an action's tab: newest marked) or by last activity.
  const [sort, pickSort] = useLeadSort(tab);
  const newest = setAside ? "-parked_at" : openAction ? "-action_at" : "-created_at";
  const ordering =
    sort === "activity" ? (tab === "responded" ? ACTIVITY_ORDERING[view] : ANY_ACTIVITY_ORDERING) : newest;
  // What each person sees is decided by the backend.
  const { items, count, isLoading } = useLeadsList(filters, page, pageSize, ordering, tab);
  const tabCounts = useLeadCounts(
    filters,
    tabs.map((t) => t.key),
  );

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

  // The row on this page, else the lead the side panel loaded: a lead can leave
  // the list (a live change moved it to another tab) while its panel is open.
  const rowLead: LeadListItem | null = actionId ? items.find((l) => l.id === actionId) ?? null : null;
  const { lead: openedLead } = useLead(actionId != null && rowLead == null ? actionId : undefined);
  const activeLead: LeadActionTarget | null = rowLead ?? openedLead ?? null;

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
          {can("leads.export") && (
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
          )}
          {can("email.templates.view") && (
            <Button variant="outline" onClick={() => navigate("/email-templates")}>
              <Mail /> Email templates
            </Button>
          )}
          {can("recycle_bin.view") && (
            <Button variant="outline" onClick={() => navigate("/leads/recycle-bin")}>
              <Trash2 /> Recycle bin
            </Button>
          )}
          {can("leads.create") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setQuickAddOpen(true)}>
              <Plus /> New lead
            </Button>
          )}
        </div>
      </div>

      <LeadSummaryCards summary={summaryQ.data} />

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex gap-1 overflow-x-auto border-b px-4" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => changeTab(t.key)}
              className={cn(
                "-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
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
          <LeadFilters
            value={filters}
            onChange={updateFilters}
            options={options}
            sort={
              <Select
                value={sort}
                onValueChange={(v) => {
                  pickSort(v as LeadSort);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Sort" className="h-9 w-auto shrink-0 gap-2 rounded-full">
                  <ArrowDownUp className="size-4 opacity-60" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="activity">Last activity</SelectItem>
                </SelectContent>
              </Select>
            }
          />
        </div>

        {selected.size > 0 && (
          <div className="bg-brand-fixed-dim/15 flex items-center justify-between border-b px-4 py-2 text-sm">
            <span className="font-medium">{selected.size} selected</span>
            <div className="flex gap-2">
              {can("email.send") && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedApiIds.length === 0}
                  onClick={() => setBulkEmailOpen(true)}
                >
                  <Mail /> Email
                </Button>
              )}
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
              {can("leads.transfer") && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={selectedApiIds.length === 0}
                  onClick={() => setBulkTransferOpen(true)}
                >
                  <ArrowRightLeft /> Transfer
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
              {can("leads.export") && (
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
              )}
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
            search={filters.search}
            tab={tab}
            action={openAction}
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
            showActivity={tab === "responded" || sort === "activity"}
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
            <Button aria-keyshortcuts="[" variant="outline" size="sm" disabled={currentPage <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft /> Previous
            </Button>
            <span className="text-muted-foreground px-3 text-sm">
              Page {currentPage} of {totalPages}
            </span>
            <Button aria-keyshortcuts="]" aria-label="Next page" variant="outline" size="sm" disabled={currentPage >= totalPages} onClick={() => setPage((p) => p + 1)}>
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
        onMoved={() => {
          if (actionId === panelId) setPanelOpen(false);
        }}
      />

      <TransferDialog
        open={bulkTransferOpen}
        leads={items
          .filter((l) => selected.has(l.id) && l.apiId != null)
          .map((l) => ({ id: l.apiId as number, name: l.fullName }))}
        onClose={() => setBulkTransferOpen(false)}
        onMoved={() => setSelected(new Set())}
      />

      <EmailComposer
        open={bulkEmailOpen}
        onClose={() => setBulkEmailOpen(false)}
        onSent={() => setSelected(new Set())}
        leads={items
          .filter((l) => selected.has(l.id) && l.apiId != null)
          .map((l) => ({ id: l.apiId as number, name: l.fullName, email: l.email }))}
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
