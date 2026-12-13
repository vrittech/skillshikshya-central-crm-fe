import { Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { MonthPicker } from "@/components/month-picker";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useVisitSummary, useVisits } from "@/hooks/use-b2b-work";
import { money, thisMonth, visitKindLabel, visitModeLabel } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { VisitDialog } from "@/pages/organizations/visit-dialog";
import { useTeam } from "@/hooks/use-team";
import { VISIT_KINDS, type ApiVisit, type VisitKind } from "@/types/b2b";

/** Every visit to every organization, a month at a time (the visit sheet's tabs). */
export default function VisitsPage() {
  const { can } = useRole();
  const team = useTeam();
  const [month, setMonth] = useState<string | null>(thisMonth());
  const [kind, setKind] = useState<VisitKind | null>(null);
  const [member, setMember] = useState<number | null>(null);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dialog, setDialog] = useState<{ visit: ApiVisit | null } | null>(null);

  useEffect(() => setPage(1), [month, kind, member, search, pageSize]);

  const filters = useMemo(
    () => ({ month: month ?? undefined, team: member ?? undefined, search: search || undefined }),
    [month, member, search],
  );
  const summaryQ = useVisitSummary(filters);
  const listQ = useVisits({ ...filters, kind: kind ?? undefined, page, page_size: pageSize });
  const rows = listQ.data?.results ?? [];
  const s = summaryQ.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Visits</h1>
        {can("visits.add") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setDialog({ visit: null })}>
            <Plus /> Add visit
          </Button>
        )}
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            {month != null ? (
              <MonthPicker value={month} onChange={setMonth} />
            ) : (
              <Chip active onClick={() => setMonth(thisMonth())}>
                All months
              </Chip>
            )}
            {month != null && (
              <Chip active={false} onClick={() => setMonth(null)}>
                All months
              </Chip>
            )}
            <div className="relative min-w-56 flex-1">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search organization, person or notes"
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Kind">
            <Chip active={kind == null} onClick={() => setKind(null)}>
              All {s ? `· ${s.total}` : ""}
            </Chip>
            {VISIT_KINDS.filter((k) => !s || s.by_kind[k.value] > 0 || kind === k.value).map((k) => (
              <Chip key={k.value} active={kind === k.value} onClick={() => setKind(kind === k.value ? null : k.value)}>
                {k.label}
                {s && ` · ${s.by_kind[k.value] ?? 0}`}
              </Chip>
            ))}
          </div>
          {team.length > 1 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Team">
              <Chip active={member == null} onClick={() => setMember(null)}>
                Everyone
              </Chip>
              {team.map((p) => {
                const n = s?.by_team.find((t) => t.user === p.id)?.count;
                return (
                  <Chip key={p.id} active={member === p.id} onClick={() => setMember(member === p.id ? null : p.id)}>
                    {p.name}
                    {n ? ` · ${n}` : ""}
                  </Chip>
                );
              })}
            </div>
          )}
          {s && s.rides.length > 0 && (
            <p className="text-muted-foreground text-xs">
              Rides: {s.rides.map((r) => `${r.name} ${r.count}`).join(" · ")}
            </p>
          )}
        </div>

        {listQ.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={search || kind || member ? "No visits match" : "No visits this month"} description="" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Organization</TableHead>
                <TableHead>Met</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Team</TableHead>
                <TableHead>Ride</TableHead>
                <TableHead>Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((v) => (
                <TableRow
                  key={v.id}
                  className={cn(can("visits.edit") && "cursor-pointer")}
                  onClick={() => can("visits.edit") && setDialog({ visit: v })}
                >
                  <TableCell className="text-sm whitespace-nowrap tabular-nums">{formatDate(v.date)}</TableCell>
                  <TableCell className="max-w-60 whitespace-normal">
                    <Link
                      to={`/leads/${v.lead}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium hover:underline"
                    >
                      {v.lead_name}
                    </Link>
                    {v.lead_sector_name && <p className="text-muted-foreground text-xs">{v.lead_sector_name}</p>}
                  </TableCell>
                  <TableCell className="max-w-44 text-sm whitespace-normal">{v.contact_name || v.met || "—"}</TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {visitKindLabel(v.kind)}
                    <p className="text-muted-foreground text-xs">
                      {[visitModeLabel(v.mode), v.training_title].filter(Boolean).join(" · ")}
                    </p>
                  </TableCell>
                  <TableCell className="max-w-44 text-sm whitespace-normal">{v.team_names.join(", ") || "—"}</TableCell>
                  <TableCell className="text-sm">
                    {v.rider_names.join(", ") || "—"}
                    {Number(v.expense_total ?? 0) > 0 && (
                      <p className="text-muted-foreground text-xs tabular-nums">Spent {money(v.expense_total)}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground max-w-80 text-sm whitespace-normal">
                    <span className="line-clamp-2" title={v.notes}>
                      {v.notes || "—"}
                    </span>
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
          noun="visits"
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </div>

      <VisitDialog open={dialog != null} onClose={() => setDialog(null)} visit={dialog?.visit} />
    </div>
  );
}
