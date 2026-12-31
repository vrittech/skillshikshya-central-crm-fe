import { CheckCircle2, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useMarkMentorPaymentsPaid, useMentorPaymentSummary, useMentorPayments } from "@/hooks/use-mentor-payments";
import { money, thisMonth, todayIso } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { MentorPayment, MentorPaymentParams, MentorPaymentStatus } from "@/types/mentor-payments";

const STATUS_STYLE: Record<MentorPaymentStatus, string> = {
  to_pay: "border-amber-200 bg-amber-50 text-amber-800",
  paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
  counted: "border-border text-muted-foreground",
};

/** "2026-12" → "December 2026". */
function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

function shiftMonth(month: string, by: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** "30.00" → "30", "6.50" → "6.5". */
function sessionsText(v: string | null | undefined) {
  if (v == null || v === "") return "—";
  return String(Number(v));
}

function StatusChip({ payment }: { payment: MentorPayment }) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STATUS_STYLE[payment.status],
      )}
    >
      {payment.status === "counted" ? "Counted" : payment.status_display}
    </span>
  );
}

function BatchCell({ payment: p }: { payment: MentorPayment }) {
  return (
    <TableCell className="max-w-64 whitespace-normal">
      <p className="text-sm">{p.course_name}</p>
      <Link to={`/batches/${p.course_batch}`} className="text-muted-foreground text-xs hover:underline">
        {p.course_batch_name}
      </Link>
    </TableCell>
  );
}

/**
 * Mentor payments of course batches, one month at a time, like the client's
 * sheet: external mentors (paid per session, in parts) on top, internal
 * mentors (sessions only counted) below.
 */
export function BatchMentorPayments() {
  const [month, setMonth] = useState(thisMonth());
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const base: MentorPaymentParams = { month, ...(search ? { search } : {}) };
  const summaryQ = useMentorPaymentSummary(base);
  const s = summaryQ.data;
  const t = s?.totals;

  const tiles: [string, string | null | undefined, string?][] = [
    ["Paid this month", t ? money(t.paid) : undefined],
    ["To pay", t ? money(t.to_pay) : undefined, t && Number(t.to_pay) > 0 ? "text-amber-700" : undefined],
    ["Internal (counted)", t ? money(t.counted) : undefined],
    ["Sessions", t ? sessionsText(t.sessions) : undefined],
    ["Average rate per session", s ? (s.average_rate != null ? money(s.average_rate) : "—") : undefined],
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label="Previous month"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
          >
            <ChevronLeft />
          </Button>
          <Input
            type="month"
            aria-label="Month"
            className="w-44"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            aria-label="Next month"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
          >
            <ChevronRight />
          </Button>
          {month !== thisMonth() && (
            <Button variant="ghost" size="sm" onClick={() => setMonth(thisMonth())}>
              This month
            </Button>
          )}
        </div>
        <div className="relative ml-auto w-full min-w-56 sm:w-72">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search mentor, batch, course or note"
            className="pl-9"
          />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value, tone]) => (
          <div key={label} className="bg-card rounded-lg border p-4">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className={cn("text-lg font-semibold tabular-nums", tone)}>
              {value !== undefined ? value : <Skeleton className="h-6 w-24" />}
            </dd>
          </div>
        ))}
      </dl>

      <ExternalTable base={base} month={month} />
      <InternalTable base={base} month={month} />
      <ByMentor summary={s} loading={summaryQ.isLoading} month={month} />
    </>
  );
}

/* ------------------------------------------------------------- external */

function ExternalTable({ base, month }: { base: MentorPaymentParams; month: string }) {
  const { can } = useRole();
  const [status, setStatus] = useState<MentorPaymentStatus | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [paidOn, setPaidOn] = useState(todayIso());
  const [pickOpen, setPickOpen] = useState(false);
  const markPaid = useMarkMentorPaymentsPaid();
  const canMark = can("mentor_payments.change");
  const key = `${base.month}|${base.search ?? ""}|${status ?? ""}|${pageSize}`;
  useEffect(() => {
    setPage(1);
    setTicks(new Set());
  }, [key]);

  const q = useMentorPayments({
    ...base,
    internal: false,
    ...(status ? { status } : {}),
    ordering: "due_on",
    page,
    page_size: pageSize,
  });
  const rows = q.data?.results ?? [];
  const tickable = rows.filter((r) => r.status === "to_pay");
  const allTicked = tickable.length > 0 && tickable.every((r) => ticks.has(r.id));

  function toggle(id: number, on: boolean) {
    setTicks((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function mark() {
    markPaid.mutate(
      { ids: [...ticks], paid_on: paidOn || undefined },
      {
        onSuccess: () => {
          setTicks(new Set());
          setPickOpen(false);
        },
      },
    );
  }

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <h2 className="mr-2 text-base font-semibold">External mentors</h2>
        {(
          [
            [null, "All"],
            ["to_pay", "To pay"],
            ["paid", "Paid"],
          ] as const
        ).map(([value, label]) => (
          <Chip key={label} active={status === value} onClick={() => setStatus(value)}>
            {label}
          </Chip>
        ))}
        {canMark && ticks.size > 0 && (
          <Popover open={pickOpen} onOpenChange={setPickOpen}>
            <PopoverTrigger asChild>
              <Button variant="brand" size="sm" className="ml-auto">
                <CheckCircle2 /> Mark {ticks.size} paid
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 space-y-3">
              <div className="grid gap-2">
                <Label htmlFor="mentor-paid-on">Paid on</Label>
                <Input id="mentor-paid-on" type="date" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </div>
              <Button
                variant="brand"
                className="w-full"
                loading={markPaid.isPending}
                disabled={markPaid.isPending}
                onClick={mark}
              >
                Mark paid
              </Button>
            </PopoverContent>
          </Popover>
        )}
      </div>
      {q.isLoading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title={`No external mentor payments in ${monthLabel(month)}`} description="" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {canMark && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Tick every payment to pay"
                    checked={allTicked}
                    disabled={tickable.length === 0}
                    onCheckedChange={(on) =>
                      setTicks(on === true ? new Set(tickable.map((r) => r.id)) : new Set())
                    }
                  />
                </TableHead>
              )}
              <TableHead>Mentor</TableHead>
              <TableHead>Course / Batch</TableHead>
              <TableHead className="text-right">Rate per session</TableHead>
              <TableHead>Part</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Due on</TableHead>
              <TableHead>Paid on</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id} data-state={ticks.has(p.id) ? "selected" : undefined}>
                {canMark && (
                  <TableCell>
                    <Checkbox
                      aria-label={`Tick ${p.mentor_name}, ${p.part_display}`}
                      checked={ticks.has(p.id)}
                      disabled={p.status !== "to_pay"}
                      onCheckedChange={(on) => toggle(p.id, on === true)}
                    />
                  </TableCell>
                )}
                <TableCell className="font-medium">{p.mentor_name}</TableCell>
                <BatchCell payment={p} />
                <TableCell className="text-right text-sm tabular-nums">{p.rate != null ? money(p.rate) : "—"}</TableCell>
                <TableCell className="text-sm whitespace-nowrap">{p.part_display || "One-off"}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">{sessionsText(p.sessions)}</TableCell>
                <TableCell className="text-right text-sm font-medium tabular-nums">{money(p.amount)}</TableCell>
                <TableCell className="text-sm whitespace-nowrap">{p.due_on ? formatDate(p.due_on) : "—"}</TableCell>
                <TableCell className="text-sm whitespace-nowrap">{p.paid_on ? formatDate(p.paid_on) : "—"}</TableCell>
                <TableCell>
                  <StatusChip payment={p} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ListPager
        page={page}
        pageSize={pageSize}
        count={q.data?.count ?? 0}
        noun="payments"
        onPage={setPage}
        onPageSize={(n) => setPageSize(Math.min(n, 100))}
      />
    </div>
  );
}

/* ------------------------------------------------------------- internal */

function InternalTable({ base, month }: { base: MentorPaymentParams; month: string }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const key = `${base.month}|${base.search ?? ""}|${pageSize}`;
  useEffect(() => setPage(1), [key]);
  const q = useMentorPayments({ ...base, internal: true, page, page_size: pageSize });
  const rows = q.data?.results ?? [];

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-baseline gap-2 border-b p-4">
        <h2 className="text-base font-semibold">Internal mentors</h2>
        <p className="text-muted-foreground text-xs">
          On salary: their sessions are counted as a batch cost, not paid.
        </p>
      </div>
      {q.isLoading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title={`No internal mentor sessions in ${monthLabel(month)}`} description="" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mentor</TableHead>
              <TableHead>Course / Batch</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              <TableHead className="text-right">Rate</TableHead>
              <TableHead className="text-right">Amount (counted)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">
                  {p.mentor_name}
                  {p.part_display && <p className="text-muted-foreground text-xs font-normal">{p.part_display}</p>}
                </TableCell>
                <BatchCell payment={p} />
                <TableCell className="text-right text-sm tabular-nums">{sessionsText(p.sessions)}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">{p.rate != null ? money(p.rate) : "—"}</TableCell>
                <TableCell className="text-right text-sm font-medium tabular-nums">{money(p.amount)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ListPager
        page={page}
        pageSize={pageSize}
        count={q.data?.count ?? 0}
        noun="sessions"
        onPage={setPage}
        onPageSize={(n) => setPageSize(Math.min(n, 100))}
      />
    </div>
  );
}

/* ------------------------------------------------------------ by mentor */

function ByMentor({
  summary,
  loading,
  month,
}: {
  summary: ReturnType<typeof useMentorPaymentSummary>["data"];
  loading: boolean;
  month: string;
}) {
  const rows = summary?.by_mentor ?? [];
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="border-b p-4">
        <h2 className="text-base font-semibold">By mentor</h2>
      </div>
      {loading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title={`No mentor payments in ${monthLabel(month)}`} description="" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mentor</TableHead>
              <TableHead className="text-right">Rate per session</TableHead>
              <TableHead className="text-right">Batches</TableHead>
              <TableHead className="text-right">Payments</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">To pay</TableHead>
              <TableHead className="text-right">Counted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => (
              <TableRow key={m.mentor}>
                <TableCell>
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium">{m.mentor_name}</span>
                    <Badge variant={m.internal ? "secondary" : "outline"}>{m.internal ? "Internal" : "External"}</Badge>
                  </div>
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {m.rate_per_session != null ? money(m.rate_per_session) : "—"}
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">{m.batches}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">{m.payments}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">{sessionsText(m.sessions)}</TableCell>
                <TableCell className="text-right text-sm font-medium tabular-nums">{money(m.amount)}</TableCell>
                <TableCell className="text-right text-sm tabular-nums">{Number(m.paid) ? money(m.paid) : "—"}</TableCell>
                <TableCell className={cn("text-right text-sm tabular-nums", Number(m.to_pay) > 0 && "text-amber-700")}>
                  {Number(m.to_pay) ? money(m.to_pay) : "—"}
                </TableCell>
                <TableCell className="text-right text-sm tabular-nums">
                  {Number(m.counted) ? money(m.counted) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
