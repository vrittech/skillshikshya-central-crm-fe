import { Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useTrainingSummary, useTrainings } from "@/hooks/use-b2b-work";
import { hoursText, money, vatLabel } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { TrainingDialog } from "@/pages/organizations/training-dialog";
import { TRAINING_STATUSES, type TrainingStatus } from "@/types/b2b";
import { TrainingSheet, TrainingStatusPill } from "./training-sheet";

/** Every training sold, with what it brings in and what its mentors cost (the money sheet). */
export default function TrainingsPage() {
  const { can } = useRole();
  const [status, setStatus] = useState<TrainingStatus | null>(null);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => setPage(1), [status, search, pageSize]);

  const filters = useMemo(() => ({ search: search || undefined }), [search]);
  const summaryQ = useTrainingSummary({ ...filters, status: status ?? undefined });
  const countsQ = useTrainingSummary(filters);
  const listQ = useTrainings({ ...filters, status: status ?? undefined, page, page_size: pageSize });
  const rows = listQ.data?.results ?? [];
  const s = summaryQ.data;
  const byStatus = countsQ.data?.by_status;
  const all = byStatus ? Object.values(byStatus).reduce((n, c) => n + c, 0) : 0;

  const cards: [string, string | undefined, string?][] = [
    ["Total", s?.total, s && Number(s.vat) ? `VAT ${money(s.vat)}` : undefined],
    ["Received", s?.received, s && Number(s.tds_deducted) ? `TDS ${money(s.tds_deducted)}` : undefined],
    ["Due", s?.due],
    ["Mentors", s?.mentor_cost, s && Number(s.mentor_to_pay) ? `${money(s.mentor_to_pay)} to pay` : undefined],
    ["Margin", s?.margin, s && Number(s.expenses ?? 0) ? `Expenses ${money(s.expenses)}` : "Before VAT, less costs"],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Trainings</h1>
        {can("trainings.add") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
            <Plus /> Add training
          </Button>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, value, sub]) => (
          <div key={label} className="bg-card rounded-lg border p-4">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className={cn("text-lg font-semibold tabular-nums", label === "Due" && Number(value) > 0 && "text-amber-700")}>
              {s ? money(value) : <Skeleton className="h-6 w-24" />}
            </dd>
            {sub && <dd className="text-muted-foreground text-xs">{sub}</dd>}
          </div>
        ))}
      </dl>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex gap-1 overflow-x-auto border-b px-4" role="tablist">
          {[{ value: null, label: "All", count: all }, ...TRAINING_STATUSES.map((t) => ({ ...t, count: byStatus?.[t.value] ?? 0 }))].map(
            (t) => (
              <button
                key={t.label}
                type="button"
                role="tab"
                aria-selected={status === t.value}
                onClick={() => setStatus(t.value)}
                className={cn(
                  "-mb-px flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium whitespace-nowrap",
                  status === t.value ? "border-primary text-foreground" : "text-muted-foreground hover:text-foreground border-transparent",
                )}
              >
                {t.label}
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", status === t.value ? "bg-primary-100 text-primary-700" : "bg-muted")}>
                  {t.count}
                </span>
              </button>
            ),
          )}
        </div>
        <div className="border-b p-4">
          <div className="relative max-w-md">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search training or organization"
              className="pl-9"
            />
          </div>
        </div>

        {listQ.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={search || status ? "No trainings match" : "No trainings yet"} description="" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Training</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Received</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead>Mentors</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Completed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpen(t.id)}>
                  <TableCell className="max-w-56 whitespace-normal">
                    <Link to={`/leads/${t.lead}`} onClick={(e) => e.stopPropagation()} className="font-medium hover:underline">
                      {t.lead_name}
                    </Link>
                  </TableCell>
                  <TableCell className="max-w-56 whitespace-normal">
                    <p className="text-sm">{t.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {[t.hours && `${hoursText(t.hours)} h`, t.days && `${t.days} days`].filter(Boolean).join(" · ")}
                    </p>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <p className="text-sm font-medium">{money(t.total)}</p>
                    <p className="text-muted-foreground text-xs">{vatLabel(t.vat)}</p>
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{money(t.received)}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right text-sm tabular-nums",
                      Number(t.due) > 0 && t.status !== "cancelled" && "font-medium text-amber-700",
                    )}
                  >
                    {Number(t.due) > 0 ? money(t.due) : "—"}
                  </TableCell>
                  <TableCell className="max-w-48 whitespace-normal">
                    <p className="text-sm">{t.mentor_names.join(", ") || "—"}</p>
                    {Number(t.mentor_cost) > 0 && <p className="text-muted-foreground text-xs">{money(t.mentor_cost)}</p>}
                  </TableCell>
                  <TableCell>
                    <TrainingStatusPill status={t.status} />
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">{t.end_date ? formatDate(t.end_date) : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ListPager
          page={page}
          pageSize={pageSize}
          count={listQ.data?.count ?? 0}
          noun="trainings"
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </div>

      <TrainingDialog open={adding} onClose={() => setAdding(false)} onSaved={(t) => setOpen(t.id)} />
      <TrainingSheet trainingId={open} onClose={() => setOpen(null)} />
    </div>
  );
}
