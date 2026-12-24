import { ChevronLeft, ChevronRight, Download, PhoneCall, Search } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { CopyText } from "@/components/copy-text";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useLedger, useLedgerOptions } from "@/hooks/use-ledger";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatPhone } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { FilterSelect } from "@/pages/leads/components/lead-filters";
import { LeadActionDialogs, type LeadAction, type LeadActionTarget } from "@/pages/leads/components/lead-action-dialogs";
import { LeadSidePanel } from "@/pages/leads/components/lead-side-panel";
import { leadsService } from "@/services/leads.service";
import type { ApiLedgerLead, ApiLedgerOption, LedgerParams } from "@/types/leads-api";

type Enrolled = "all" | "no" | "yes";
type Source = "all" | "sheet" | "otj";

const ENROLLED_PARAM: Record<Enrolled, boolean | undefined> = { all: undefined, no: false, yes: true };

/** The sheet's remarks column, if the row has one. */
function remarks(lead: ApiLedgerLead) {
  return lead.sheet?.columns.find(([name]) => /remarks/i.test(name))?.[1] ?? "";
}

function options(list: ApiLedgerOption[] | undefined) {
  return (list ?? []).map((o) => ({ value: o.value, label: `${o.value} (${o.leads})` }));
}

function target(lead: ApiLedgerLead): LeadActionTarget {
  return {
    fullName: lead.full_name,
    apiId: lead.id,
    assignedTo: lead.assigned_counselor != null ? String(lead.assigned_counselor) : null,
    assignedToName: lead.assigned_counselor_name ?? undefined,
    primaryPhone: lead.phone ?? undefined,
    email: lead.email ?? undefined,
    primaryCourseId: lead.primary_course,
  };
}

/**
 * Ledger: enquiries from the old Google Sheet that nobody has answered in the
 * CRM yet. Logging a call, a follow-up or an enquiry moves one to Leads › Responded.
 */
export default function LedgerPage() {
  const { can } = useRole();
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [enrolled, setEnrolled] = useState<Enrolled>("all");
  const [callStatus, setCallStatus] = useState("all");
  const [course, setCourse] = useState("all");
  const [year, setYear] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [panelId, setPanelId] = useState<string | null>(null);
  // The lead open in the panel: kept after a call takes it off this list.
  const [panelLead, setPanelLead] = useState<LeadActionTarget | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [action, setAction] = useState<LeadAction>(null);
  const [actionLead, setActionLead] = useState<LeadActionTarget | null>(null);

  const typed = useDebouncedValue(search.trim());
  const params: LedgerParams = {
    page,
    page_size: pageSize,
    ...(typed && { search: typed }),
    ...(ENROLLED_PARAM[enrolled] != null && { sheet_enrolled: ENROLLED_PARAM[enrolled] }),
    ...(callStatus !== "all" && { sheet_call_status: callStatus }),
    ...(course !== "all" && { sheet_course: course }),
    ...(year !== "all" && { ledger_year: Number(year) }),
    ...(source !== "all" && { ledger_source: source }),
  };
  const ledgerQ = useLedger(params);
  const optionsQ = useLedgerOptions();
  const rows = ledgerQ.data?.results ?? [];
  const count = ledgerQ.data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const start = (page - 1) * pageSize;
  const total = optionsQ.data?.total ?? 0;
  // The sheet filters count sheet leads only (older servers send no split: all are sheet leads).
  const sheetCount = optionsQ.data?.sheet ?? total;
  const otjCount = optionsQ.data?.otj_completed ?? 0;
  const enrolledCount = optionsQ.data?.enrolled ?? 0;
  const sheetFilters = source !== "otj";
  const canLog = can("leads.log_activity");
  const [exporting, setExporting] = useState(false);

  /** Downloads what the filters and search show, as Excel. */
  async function exportLedger() {
    setExporting(true);
    try {
      await leadsService.exportLedger(params);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export the ledger"));
    } finally {
      setExporting(false);
    }
  }

  function pick<T>(set: (v: T) => void) {
    return (v: T) => {
      set(v);
      setPage(1);
    };
  }

  /** OTJ rows have no sheet rows, so the sheet filters go when only OTJ is shown. */
  function pickSource(v: Source) {
    setSource(v);
    if (v === "otj") {
      setEnrolled("all");
      setCallStatus("all");
      setCourse("all");
      setYear("all");
    }
    setPage(1);
  }

  function open(lead: ApiLedgerLead) {
    setPanelId(String(lead.id));
    setPanelLead(target(lead));
    setPanelOpen(true);
  }

  function act(a: LeadAction, lead: LeadActionTarget) {
    setActionLead(lead);
    setAction(a);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Ledger</h1>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-64 flex-1">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input
                placeholder="Search by name, phone or email"
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {can("leads.export") && (
              <Button variant="outline" loading={exporting} disabled={exporting || count === 0} onClick={() => void exportLedger()}>
                <Download /> Export
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Source" className="flex flex-wrap gap-1.5">
              <Chip active={source === "all"} onClick={() => pickSource("all")}>
                All {optionsQ.data && <span className="tabular-nums">{total}</span>}
              </Chip>
              <Chip active={source === "sheet"} onClick={() => pickSource("sheet")}>
                From sheet {optionsQ.data && <span className="tabular-nums">{sheetCount}</span>}
              </Chip>
              <Chip active={source === "otj"} onClick={() => pickSource("otj")}>
                OTJ completed {optionsQ.data && <span className="tabular-nums">{otjCount}</span>}
              </Chip>
            </div>
            {sheetFilters && (
              <>
                <span className="bg-border mx-1 h-5 w-px" aria-hidden />
                <div role="group" aria-label="Enrollment on the sheet" className="flex flex-wrap gap-1.5">
                  <Chip
                    active={enrolled === "no"}
                    onClick={() => pick(setEnrolled)(enrolled === "no" ? "all" : "no")}
                  >
                    Not enrolled {optionsQ.data && <span className="tabular-nums">{sheetCount - enrolledCount}</span>}
                  </Chip>
                  <Chip
                    active={enrolled === "yes"}
                    onClick={() => pick(setEnrolled)(enrolled === "yes" ? "all" : "yes")}
                  >
                    Enrolled {optionsQ.data && <span className="tabular-nums">{enrolledCount}</span>}
                  </Chip>
                </div>
              </>
            )}
            {sheetFilters && (
              <>
                <FilterSelect
                  label="Call status"
                  value={callStatus}
                  onChange={pick(setCallStatus)}
                  allLabel="All call statuses"
                  options={options(optionsQ.data?.call_status)}
                />
                <FilterSelect
                  label="Course"
                  value={course}
                  onChange={pick(setCourse)}
                  allLabel="All courses"
                  options={options(optionsQ.data?.course)}
                />
                <FilterSelect
                  label="Year"
                  value={year}
                  onChange={pick(setYear)}
                  allLabel="All years"
                  options={(optionsQ.data?.years ?? []).map((y) => ({ value: String(y), label: String(y) }))}
                />
              </>
            )}
          </div>
        </div>

        {ledgerQ.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground py-16 text-center text-sm">No leads on Ledger</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Call status</TableHead>
                <TableHead>Remarks</TableHead>
                <TableHead>Enrollment</TableHead>
                {canLog && <TableHead className="w-0" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((lead) => {
                const row = lead.sheet;
                const otj = lead.ledger_source === "otj" ? lead.otj : null;
                const isOpen = panelOpen && panelId === String(lead.id);
                return (
                  <TableRow
                    key={lead.id}
                    className={cn("cursor-pointer", isOpen && "bg-muted/60")}
                    onClick={() => open(lead)}
                  >
                    <TableCell className="whitespace-nowrap">
                      {formatDate(lead.ledger_date ?? lead.ledger_at ?? undefined)}
                      {!otj && lead.sheet_rows_count > 1 && (
                        <span className="text-muted-foreground block text-xs">{lead.sheet_rows_count} rows</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-56">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p className="truncate font-medium">{lead.full_name || "—"}</p>
                        {lead.is_student && <Badge variant="brand">Student</Badge>}
                      </div>
                      {lead.phone && (
                        <span className="text-muted-foreground text-xs" onClick={(e) => e.stopPropagation()}>
                          <CopyText text={lead.phone} label="Phone" display={formatPhone(lead.phone)} />
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-44 truncate">{row?.course_name || lead.primary_course_name || "—"}</TableCell>
                    {otj ? (
                      <TableCell colSpan={3} onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm">
                          <Badge variant="outline" className="border-orange-200 bg-orange-50 text-orange-700">
                            OTJ
                          </Badge>
                          <Link to={`/otj/partners/${otj.partner}`} className="hover:underline">
                            {otj.partner_name}
                          </Link>
                          <span className="text-muted-foreground">·</span>
                          <Link to={`/otj/batches/${otj.otj_batch}`} className="hover:underline">
                            {otj.otj_batch_name}
                          </Link>
                          <span className="text-muted-foreground text-xs">completed</span>
                        </div>
                      </TableCell>
                    ) : (
                      <>
                        <TableCell className="whitespace-nowrap">{row?.call_status || "—"}</TableCell>
                        <TableCell className="text-muted-foreground max-w-56 min-w-40">
                          <p className="line-clamp-2 text-sm">{remarks(lead) || "—"}</p>
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {row?.enrollment_status ? (
                            <Badge variant={row.enrollment_status.toLowerCase() === "enrolled" ? "brand" : "outline"}>
                              {row.enrollment_status}
                            </Badge>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      </>
                    )}
                    {canLog && (
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-8"
                          title="Log call"
                          aria-label={`Log call with ${lead.full_name}`}
                          onClick={() => act("log_call", target(lead))}
                        >
                          <PhoneCall />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground text-sm">
              {count === 0 ? "No leads" : `Showing ${start + 1}–${Math.min(start + pageSize, count)} of ${count} leads`}
            </span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                setPageSize(Number(v));
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-[4.5rem]" aria-label="Rows per page">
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
            <Button aria-keyshortcuts="[" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft /> Previous
            </Button>
            <span className="text-muted-foreground px-3 text-sm">
              Page {page} of {totalPages}
            </span>
            <Button aria-keyshortcuts="]" aria-label="Next page" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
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
          if (panelLead && String(panelLead.apiId) === id) act(a, panelLead);
        }}
      />

      <LeadActionDialogs
        action={action}
        lead={actionLead}
        onClose={() => {
          setAction(null);
          setActionLead(null);
        }}
        onDeleted={() => setPanelOpen(false)}
      />
    </div>
  );
}
