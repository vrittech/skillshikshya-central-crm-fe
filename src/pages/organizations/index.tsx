import { CalendarPlus, Columns3, List, Mail, PhoneCall, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useOrganizations, useSectors, useStageCounts } from "@/hooks/use-b2b";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { formatDate, formatDue, formatPhone, isOverdue, timeAgo } from "@/lib/leads-format";
import { telHref } from "@/lib/phone";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { EmailComposer } from "@/pages/leads/components/email-composer";
import { LeadActionDialogs, type LeadAction } from "@/pages/leads/components/lead-action-dialogs";
import type { LeadListParams } from "@/services/leads.service";
import type { ApiLead } from "@/types/leads-api";
import { OrganizationFormDialog } from "./organization-form-dialog";
import { targetOf } from "./org-helpers";
import { StageSelect } from "./parts";
import { StageBoard } from "./stage-board";

type View = "list" | "board";
type Sort = "newest" | "activity" | "name";
const VIEW_KEY = "scc.b2b.view";
const ORDERING: Record<Sort, string> = { newest: "-created_at", activity: "-last_any_at", name: "full_name" };

/** The B2B workspace's leads: one row per organization. */
export default function OrganizationsPage() {
  const navigate = useNavigate();
  const { can } = useRole();
  const { user } = useAuth();
  const [view, setView] = useState<View>(() => (localStorage.getItem(VIEW_KEY) === "board" ? "board" : "list"));
  const [stage, setStage] = useState<number | "all" | "none">("all");
  const [sector, setSector] = useState<number | null>(null);
  const [mine, setMine] = useState(false);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [sort, setSort] = useState<Sort>("activity");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [action, setAction] = useState<{ kind: LeadAction; lead: ApiLead } | null>(null);
  const [adding, setAdding] = useState(false);
  const [emailing, setEmailing] = useState(false);

  useEffect(() => localStorage.setItem(VIEW_KEY, view), [view]);
  // A new filter starts again at page 1 with nothing ticked.
  useEffect(() => {
    setPage(1);
    setSelected(new Set());
  }, [stage, sector, mine, search, sort, pageSize]);

  const base: LeadListParams = useMemo(
    () => ({
      search: search || undefined,
      sector: sector ?? undefined,
      assigned_counselor: mine && user ? user.id : undefined,
      ordering: ORDERING[sort],
    }),
    [search, sector, mine, user, sort],
  );
  const listParams: LeadListParams = {
    ...base,
    ...(stage === "none" ? { status__isnull: true } : stage !== "all" ? { status: stage } : {}),
    page,
    page_size: pageSize,
  };

  const statusesQ = useLeadStatuses();
  const sectorsQ = useSectors();
  const countsQ = useStageCounts({ search: base.search, sector: base.sector, assigned_counselor: base.assigned_counselor });
  const listQ = useOrganizations(listParams);
  const stages = (statusesQ.data?.results ?? []).filter((s) => s.is_active);
  const sectors = (sectorsQ.data?.results ?? []).filter((s) => s.is_active);
  const countOf = (status: number | null) => countsQ.data?.find((c) => c.status === status)?.count ?? 0;
  const total = (countsQ.data ?? []).reduce((n, c) => n + c.count, 0);
  const rows = listQ.data?.results ?? [];
  const allTicked = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const picked = rows.filter((r) => selected.has(r.id));

  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Organizations</h1>
        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-muted flex rounded-full p-0.5" role="tablist" aria-label="View">
            {(
              [
                ["list", "List", List],
                ["board", "Board", Columns3],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={view === key}
                onClick={() => setView(key)}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium",
                  view === key ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
          {can("leads.create") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
              <Plus /> New organization
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        {view === "list" && (
          <div className="flex gap-1 overflow-x-auto border-b px-4" role="tablist">
            {[
              { key: "all" as const, label: "All", count: total, color: undefined },
              ...stages.map((s) => ({ key: s.id, label: s.name, count: countOf(s.id), color: s.color })),
              ...(countOf(null) > 0 ? [{ key: "none" as const, label: "No stage", count: countOf(null), color: undefined }] : []),
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={stage === t.key}
                onClick={() => setStage(t.key)}
                className={cn(
                  "-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap transition-colors",
                  stage === t.key
                    ? "border-primary text-foreground"
                    : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {t.color && <span className="size-2 rounded-full" style={{ backgroundColor: t.color }} />}
                {t.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    stage === t.key ? "bg-primary-100 text-primary-700" : "bg-muted",
                  )}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-56 flex-1">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search name, phone, email or contact person"
                className="pl-9"
              />
            </div>
            <div className="bg-muted flex rounded-full p-0.5">
              {[
                [false, "Everyone"],
                [true, "Mine"],
              ].map(([value, label]) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={mine === value}
                  onClick={() => setMine(value as boolean)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium",
                    mine === value ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
            <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
              <SelectTrigger aria-label="Sort" className="h-9 w-auto shrink-0 gap-2 rounded-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="activity">Last activity</SelectItem>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="name">Name A–Z</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {sectors.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <Chip active={sector == null} onClick={() => setSector(null)}>
                All sectors
              </Chip>
              {sectors.map((s) => (
                <Chip key={s.id} active={sector === s.id} onClick={() => setSector(sector === s.id ? null : s.id)}>
                  {s.name}
                </Chip>
              ))}
            </div>
          )}
        </div>

        {view === "board" ? (
          <StageBoard base={base} stages={stages} countOf={countOf} />
        ) : (
          <>
            {selected.size > 0 && (
              <div className="bg-brand-fixed-dim/15 flex items-center justify-between border-b px-4 py-2 text-sm">
                <span className="font-medium">{selected.size} selected</span>
                {can("email.send") && (
                  <Button size="sm" variant="outline" onClick={() => setEmailing(true)}>
                    <Mail /> Email
                  </Button>
                )}
              </div>
            )}
            {listQ.isLoading ? (
              <div className="space-y-2 p-4">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <EmptyState
                title={search || sector || mine || stage !== "all" ? "No organizations match" : "No organizations yet"}
                description=""
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Select all"
                        checked={allTicked}
                        onCheckedChange={(on) => setSelected(on ? new Set(rows.map((r) => r.id)) : new Set())}
                      />
                    </TableHead>
                    <TableHead>Organization</TableHead>
                    <TableHead>Contact person</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead>Last call</TableHead>
                    <TableHead>Last visit</TableHead>
                    <TableHead>Emailed</TableHead>
                    <TableHead>Next follow-up</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((o) => (
                    <TableRow key={o.id} className="cursor-pointer" onClick={() => navigate(`/leads/${o.id}`)}>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          aria-label={`Select ${o.full_name}`}
                          checked={selected.has(o.id)}
                          onCheckedChange={() => toggle(o.id)}
                        />
                      </TableCell>
                      <TableCell className="max-w-72 whitespace-normal">
                        <p className="font-medium">{o.full_name || o.reference_number}</p>
                        <p className="text-muted-foreground text-xs">
                          {[o.sector_name, o.address].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-60 whitespace-normal">
                        {o.first_contact ? (
                          <>
                            <p className="text-sm">
                              {o.first_contact.name}
                              {o.first_contact.designation && (
                                <span className="text-muted-foreground"> · {o.first_contact.designation}</span>
                              )}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              {formatPhone(o.first_contact.phone || o.phone) || "—"}
                              {(o.contacts_count ?? 0) > 1 && ` · +${(o.contacts_count ?? 1) - 1} more`}
                            </p>
                          </>
                        ) : o.phone ? (
                          <a
                            href={telHref(o.phone)}
                            onClick={(e) => e.stopPropagation()}
                            className="text-sm hover:underline"
                          >
                            {formatPhone(o.phone)}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <StageSelect lead={o} disabled={!can("leads.edit")} />
                      </TableCell>
                      <TableCell className="max-w-48 whitespace-normal">
                        {o.last_call_at ? (
                          <>
                            <p className="text-sm">{o.last_call_outcome || "Called"}</p>
                            <p className="text-muted-foreground text-xs">{timeAgo(o.last_call_at)} ago</p>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {o.last_visit_at ? (
                          <>
                            <p>{formatDate(o.last_visit_at)}</p>
                            {(o.visits_count ?? 0) > 1 && <p className="text-muted-foreground text-xs">{o.visits_count} visits</p>}
                          </>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-sm">{o.last_emailed_at ? formatDate(o.last_emailed_at) : "—"}</TableCell>
                      <TableCell
                        className={cn("text-sm", isOverdue(o.next_followup_at ?? undefined) && "text-destructive font-medium")}
                      >
                        {formatDue(o.next_followup_at)}
                      </TableCell>
                      <TableCell className="text-sm">{o.assigned_counselor_name || "—"}</TableCell>
                      <TableCell onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-1">
                          {can("calls.log") && (
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Log call"
                              title="Log call"
                              onClick={() => setAction({ kind: "log_call", lead: o })}
                            >
                              <PhoneCall />
                            </Button>
                          )}
                          {can("followups.add") && (
                            <Button
                              size="icon"
                              variant="ghost"
                              aria-label="Follow-up"
                              title="Follow-up"
                              onClick={() => setAction({ kind: "follow_up", lead: o })}
                            >
                              <CalendarPlus />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <ListPager
              page={page}
              pageSize={pageSize}
              count={listQ.data?.count ?? 0}
              noun="organizations"
              onPage={setPage}
              onPageSize={setPageSize}
            />
          </>
        )}
      </div>

      <OrganizationFormDialog open={adding} onClose={() => setAdding(false)} />
      <LeadActionDialogs
        action={action?.kind ?? null}
        lead={action ? targetOf(action.lead) : null}
        onClose={() => setAction(null)}
      />
      <EmailComposer
        open={emailing}
        leads={picked.map((o) => ({ id: o.id, name: o.full_name, email: o.email || o.first_contact?.email || null }))}
        onClose={() => setEmailing(false)}
        onSent={() => setSelected(new Set())}
      />
    </div>
  );
}
