/**
 * Agents: who holds how many leads, who sold whom, and what came of it —
 * sales, money in, refunds, lost sales and money owed, per agent. A row opens
 * the agent's sales, pending enrollments, refunds, leads and agent changes.
 */
import { ArrowDown, ArrowUp, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DailyBarChart, MeterList, type MeterRow } from "@/components/charts";
import { DateRange } from "@/components/date-range";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAgentDetail, useAgentSales } from "@/hooks/use-reports";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type {
  AgentDetailReport,
  AgentFigures,
  AgentReportParams,
  AgentRow,
  AgentSale,
  AgentTrend,
  Money,
} from "@/types/agents";

/* ------------------------------------------------------------ helpers */

function money(value: Money | undefined) {
  return value == null ? "—" : formatNPR(Number(value));
}

/** "1 student", "3 students". */
function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function num(value: Money | number | null | undefined) {
  return value == null ? -Infinity : Number(value);
}

/** YYYY-MM-DD in the browser's time zone. */
function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Period = "this_month" | "last_month" | "last_30" | "this_year" | "all" | "custom";

const PERIODS: { value: Period; label: string }[] = [
  { value: "this_month", label: "This month" },
  { value: "last_month", label: "Last month" },
  { value: "last_30", label: "Last 30 days" },
  { value: "this_year", label: "This year" },
  { value: "all", label: "All time" },
  { value: "custom", label: "Custom" },
];

function periodRange(period: Period, from: string, to: string) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (period) {
    case "this_month":
      return { start_date: iso(new Date(y, m, 1)), end_date: iso(new Date(y, m + 1, 0)) };
    case "last_month":
      return { start_date: iso(new Date(y, m - 1, 1)), end_date: iso(new Date(y, m, 0)) };
    case "last_30":
      return { start_date: iso(new Date(y, m, now.getDate() - 29)), end_date: iso(now) };
    case "this_year":
      return { start_date: iso(new Date(y, 0, 1)), end_date: iso(now) };
    case "custom":
      return { start_date: from || undefined, end_date: to || undefined };
    default:
      return {};
  }
}

const STATUS_VARIANT: Record<string, "warning" | "destructive" | "secondary" | "brand"> = {
  pending: "warning",
  cancelled: "destructive",
  dropped_out: "destructive",
  completed: "brand",
};

/* ------------------------------------------------------------ pieces */

function Kpi({
  label,
  value,
  sub,
  loading,
  tone,
  compact,
}: {
  label: string;
  value: string | number | undefined;
  sub?: string;
  loading: boolean;
  tone?: "bad";
  compact?: boolean;
}) {
  return (
    <Card className={cn("min-w-0 gap-2", compact ? "py-4" : "py-5")}>
      <CardHeader className={cn(compact && "px-4")}>
        <CardDescription className="truncate text-sm text-neutral-500">
          {label}
        </CardDescription>
      </CardHeader>
      <CardContent className={cn(compact && "px-4")}>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p
              title={value != null ? String(value) : undefined}
              className={cn(
                "font-headline truncate font-semibold tabular-nums",
                compact ? "text-lg" : "text-2xl",
                tone === "bad" && "text-destructive",
              )}
            >
              {value ?? 0}
            </p>
            {sub && <p className="text-muted-foreground mt-1 truncate text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function agentName(row: { agent: AgentRow["agent"] }) {
  return row.agent?.name ?? "No counselor";
}

function trendData(trend: AgentTrend | undefined) {
  return (trend?.results ?? []).map((p) => ({ date: p.period, value: p.sales }));
}

/* ------------------------------------------------------------ the table */

type SortKey =
  | "name"
  | "leads"
  | "conversion_rate"
  | "sales"
  | "sales_value"
  | "collected"
  | "refunds"
  | "lost"
  | "owed"
  | "target_progress";

function sortValue(row: AgentRow, key: SortKey): number | string {
  if (key === "name") return agentName(row).toLowerCase();
  return num(row[key] as Money | number | null);
}

function SortHead({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; desc: boolean };
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = sort.key === k;
  const Icon = sort.desc ? ArrowDown : ArrowUp;
  return (
    <TableHead className={className}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap hover:underline",
          active && "text-foreground",
        )}
      >
        {label}
        {active && <Icon className="size-3" />}
      </button>
    </TableHead>
  );
}

function Sub({ children }: { children: React.ReactNode }) {
  return <p className="text-muted-foreground text-xs whitespace-nowrap">{children}</p>;
}

function AgentsTable({
  rows,
  totals,
  loading,
  showMoney,
  showTarget,
  onOpen,
}: {
  rows: AgentRow[];
  totals?: AgentFigures;
  loading: boolean;
  showMoney: boolean;
  showTarget: boolean;
  onOpen: (agent: number | "none") => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "sales", desc: true });
  const sorted = useMemo(() => {
    const out = [...rows].sort((a, b) => {
      // "No agent" stays at the bottom.
      if (!a.agent !== !b.agent) return a.agent ? -1 : 1;
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      const cmp = x < y ? -1 : x > y ? 1 : 0;
      return sort.desc ? -cmp : cmp;
    });
    return out;
  }, [rows, sort]);
  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "name" }));
  const cols = 7 + (showMoney ? 3 : 0) + (showTarget ? 1 : 0);

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortHead label="Counselor" k="name" sort={sort} onSort={onSort} className="pl-6" />
          <SortHead label="Leads" k="leads" sort={sort} onSort={onSort} className="text-right" />
          <SortHead label="Conversion" k="conversion_rate" sort={sort} onSort={onSort} className="text-right" />
          <SortHead label="Sales" k="sales" sort={sort} onSort={onSort} className="text-right" />
          {showMoney && (
            <SortHead label="Sales value" k="sales_value" sort={sort} onSort={onSort} className="text-right" />
          )}
          {showMoney && (
            <SortHead label="Collected" k="collected" sort={sort} onSort={onSort} className="text-right" />
          )}
          <SortHead label="Refunds" k="refunds" sort={sort} onSort={onSort} className="text-right" />
          <SortHead label="Lost" k="lost" sort={sort} onSort={onSort} className="text-right" />
          {showMoney && <SortHead label="Owed" k="owed" sort={sort} onSort={onSort} className="text-right" />}
          {showTarget && (
            <SortHead label="Target" k="target_progress" sort={sort} onSort={onSort} className="text-right" />
          )}
          <TableHead className="pr-6" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading &&
          Array.from({ length: 4 }).map((_, i) => (
            <TableRow key={i}>
              <TableCell colSpan={cols} className="pl-6">
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ))}
        {!loading && sorted.length === 0 && (
          <TableRow>
            <TableCell colSpan={cols} className="text-muted-foreground py-10 text-center">
              No counselors.
            </TableCell>
          </TableRow>
        )}
        {!loading &&
          sorted.map((r) => {
            const key = r.agent?.id ?? "none";
            return (
              <TableRow key={key} className="cursor-pointer" onClick={() => onOpen(key)}>
                <TableCell className="pl-6">
                  <div className="flex items-center gap-2">
                    <span className={cn("font-semibold", !r.agent && "text-amber-600 dark:text-amber-400")}>
                      {agentName(r)}
                    </span>
                    {r.agent && !r.agent.is_active && <Badge variant="outline">Inactive</Badge>}
                  </div>
                  {r.agent && (
                    <Sub>{r.agent.designation || r.agent.email}</Sub>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.leads}
                  <Sub>{r.open_leads} open</Sub>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {r.conversion_rate}%<Sub>{r.converted_leads} converted</Sub>
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {r.sales}
                  {r.pending > 0 && <Sub>{r.pending} pending</Sub>}
                </TableCell>
                {showMoney && (
                  <TableCell className="text-right tabular-nums">
                    {money(r.sales_value)}
                    {r.sales > 0 && <Sub>Avg {money(r.average_sale)}</Sub>}
                  </TableCell>
                )}
                {showMoney && (
                  <TableCell className="text-right tabular-nums">
                    {money(r.collected)}
                    {r.refunds > 0 && <Sub>Net {money(r.net_collected)}</Sub>}
                  </TableCell>
                )}
                <TableCell className={cn("text-right tabular-nums", r.refunds > 0 && "text-destructive")}>
                  {r.refunds}
                  {showMoney && r.refunds > 0 && <Sub>{money(r.refunded)}</Sub>}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", r.lost > 0 && "text-destructive")}>
                  {r.lost}
                  {showMoney && r.lost > 0 && <Sub>{money(r.lost_value)}</Sub>}
                </TableCell>
                {showMoney && (
                  <TableCell className="text-right tabular-nums">
                    {money(r.owed)}
                    {r.owing_students > 0 && <Sub>{count(r.owing_students, "student")}</Sub>}
                  </TableCell>
                )}
                {showTarget && (
                  <TableCell className="text-right tabular-nums">
                    {r.target_progress != null ? `${r.target_progress}%` : "—"}
                    {r.target && <Sub>{money(r.target)}</Sub>}
                  </TableCell>
                )}
                <TableCell className="pr-6 text-right">
                  <Button size="sm" variant="ghost" className="h-7">
                    View
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        {!loading && totals && sorted.length > 1 && (
          <TableRow className="bg-muted/40 hover:bg-muted/40 font-semibold">
            <TableCell className="pl-6">Total</TableCell>
            <TableCell className="text-right tabular-nums">{totals.leads}</TableCell>
            <TableCell className="text-right tabular-nums">{totals.conversion_rate}%</TableCell>
            <TableCell className="text-right tabular-nums">{totals.sales}</TableCell>
            {showMoney && <TableCell className="text-right tabular-nums">{money(totals.sales_value)}</TableCell>}
            {showMoney && <TableCell className="text-right tabular-nums">{money(totals.collected)}</TableCell>}
            <TableCell className="text-right tabular-nums">{totals.refunds}</TableCell>
            <TableCell className="text-right tabular-nums">{totals.lost}</TableCell>
            {showMoney && <TableCell className="text-right tabular-nums">{money(totals.owed)}</TableCell>}
            {showTarget && (
              <TableCell className="text-right tabular-nums">
                {totals.target_progress != null ? `${totals.target_progress}%` : "—"}
              </TableCell>
            )}
            <TableCell className="pr-6" />
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}

/* ------------------------------------------------------------ one agent */

function Empty({ cols, text }: { cols: number; text: string }) {
  return (
    <TableRow>
      <TableCell colSpan={cols} className="text-muted-foreground py-8 text-center">
        {text}
      </TableCell>
    </TableRow>
  );
}

function SalesList({ rows, showMoney, pending }: { rows: AgentSale[]; showMoney: boolean; pending?: boolean }) {
  const cols = 4 + (showMoney ? (pending ? 1 : 3) : 0);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Student</TableHead>
          <TableHead>Course</TableHead>
          <TableHead>{pending ? "Enrolled" : "Sold on"}</TableHead>
          <TableHead>Status</TableHead>
          {showMoney && <TableHead className="text-right">Total</TableHead>}
          {showMoney && !pending && <TableHead className="text-right">Paid</TableHead>}
          {showMoney && !pending && <TableHead className="text-right">Owed</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && <Empty cols={cols} text={pending ? "No pending enrollments." : "No sales."} />}
        {rows.map((s) => (
          <TableRow key={s.enrollment}>
            <TableCell>
              <Link to={`/leads/${s.lead}`} className="font-semibold hover:underline">
                {s.name}
              </Link>
              <Sub>
                {[s.student_id, s.phone].filter(Boolean).join(" · ") || "—"}
                {s.counselor_name ? ` · Lead with ${s.counselor_name}` : ""}
              </Sub>
            </TableCell>
            <TableCell>
              <Link to={`/enrollments/${s.enrollment}`} className="hover:underline">
                {s.course_name}
              </Link>
              {s.batch_name && <Sub>{s.batch_name}</Sub>}
            </TableCell>
            <TableCell className="whitespace-nowrap">
              {formatDate((pending ? s.enrollment_date : s.confirmed_at) ?? undefined)}
            </TableCell>
            <TableCell>
              <Badge variant={STATUS_VARIANT[s.status] ?? "secondary"}>{s.status_label}</Badge>
            </TableCell>
            {showMoney && <TableCell className="text-right tabular-nums">{money(s.agreed)}</TableCell>}
            {showMoney && !pending && (
              <TableCell className="text-right tabular-nums">
                {money(s.paid)}
                {Number(s.refunded) > 0 && <Sub>Refunded {money(s.refunded)}</Sub>}
              </TableCell>
            )}
            {showMoney && !pending && (
              <TableCell className={cn("text-right tabular-nums", Number(s.owed) > 0 && "font-semibold")}>
                {money(s.owed)}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AgentBody({ data, showMoney }: { data: AgentDetailReport; showMoney: boolean }) {
  const f = data.figures;
  const leadTotal = data.leads_by_status.reduce((n, r) => n + r.count, 0);
  const leadRows: MeterRow[] = data.leads_by_status.map((r) => ({
    label: r.name,
    value: r.count,
    share: leadTotal ? Math.round((r.count / leadTotal) * 100) : 0,
  }));
  const agentKey = data.agent?.id ?? "none";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Leads" value={f.leads} sub={`${f.open_leads} open`} loading={false} compact />
        <Kpi label="Sales" value={f.sales} sub={`${f.pending} pending`} loading={false} compact />
        {showMoney ? (
          <>
            <Kpi label="Sales value" value={money(f.sales_value)} sub={`Avg ${money(f.average_sale)}`} loading={false} compact />
            <Kpi label="Collected" value={money(f.collected)} sub={`Net ${money(f.net_collected)}`} loading={false} compact />
            <Kpi
              label="Refunds"
              value={money(f.refunded)}
              sub={count(f.refunds, "refund")}
              loading={false} compact
              tone={f.refunds > 0 ? "bad" : undefined}
            />
            <Kpi label="Owed" value={money(f.owed)} sub={count(f.owing_students, "student")} loading={false} compact />
          </>
        ) : (
          <>
            <Kpi label="Students" value={f.students} loading={false} compact />
            <Kpi label="Refunds" value={f.refunds} loading={false} compact tone={f.refunds > 0 ? "bad" : undefined} />
          </>
        )}
        <Kpi label="Lost" value={f.lost} loading={false} compact tone={f.lost > 0 ? "bad" : undefined} />
        <Kpi
          label="Overdue follow-ups"
          value={f.overdue_followups}
          loading={false} compact
          tone={f.overdue_followups > 0 ? "bad" : undefined}
        />
      </div>

      {f.target && (
        <div className="rounded-xl border p-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold">Target</span>
            <span className="tabular-nums">
              {money(f.sales_value)} / {money(f.target)} · {f.target_progress}%
            </span>
          </div>
          <div className="bg-muted mt-2 h-2 overflow-hidden rounded-full">
            <div
              className="bg-brand h-full rounded-full"
              style={{ width: `${Math.min(100, f.target_progress ?? 0)}%` }}
            />
          </div>
        </div>
      )}

      <Card className="gap-3 py-5">
        <CardHeader>
          <CardTitle className="text-base">Sales</CardTitle>
        </CardHeader>
        <CardContent>
          <DailyBarChart data={trendData(data.trend)} unit={["sale", "sales"]} emptyText="No sales." />
        </CardContent>
      </Card>

      <Tabs defaultValue="sales">
        <TabsList className="flex-wrap">
          <TabsTrigger value="sales">Sales ({data.sales.length})</TabsTrigger>
          <TabsTrigger value="pending">Pending ({data.pending.length})</TabsTrigger>
          <TabsTrigger value="refunds">Refunds ({data.refunds.length})</TabsTrigger>
          <TabsTrigger value="leads">Leads ({leadTotal})</TabsTrigger>
          {data.agent && <TabsTrigger value="changes">Changes ({data.agent_changes.length})</TabsTrigger>}
        </TabsList>
        <TabsContent value="sales" className="mt-3 rounded-xl border">
          <SalesList rows={data.sales} showMoney={showMoney} />
        </TabsContent>
        <TabsContent value="pending" className="mt-3 rounded-xl border">
          <SalesList rows={data.pending} showMoney={showMoney} pending />
        </TabsContent>
        <TabsContent value="refunds" className="mt-3 rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Student</TableHead>
                {showMoney && <TableHead className="text-right">Amount</TableHead>}
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.refunds.length === 0 && <Empty cols={showMoney ? 4 : 3} text="No refunds." />}
              {data.refunds.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                  <TableCell>
                    <Link to={`/leads/${r.lead}`} className="font-semibold hover:underline">
                      {r.name}
                    </Link>
                    <Sub>
                      <Link to={`/enrollments/${r.enrollment}`} className="hover:underline">
                        {r.course_name}
                      </Link>
                    </Sub>
                  </TableCell>
                  {showMoney && (
                    <TableCell className="text-destructive text-right font-semibold tabular-nums">
                      {money(r.amount)}
                    </TableCell>
                  )}
                  <TableCell className="max-w-64 min-w-40">
                    <p className="text-sm wrap-anywhere whitespace-pre-wrap">{r.reason}</p>
                    {r.recorded_by_name && <Sub>{r.recorded_by_name}</Sub>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TabsContent>
        <TabsContent value="leads" className="mt-3 rounded-xl border p-4">
          {leadRows.length ? <MeterList rows={leadRows} /> : <p className="text-muted-foreground text-sm">No leads.</p>}
        </TabsContent>
        {data.agent && (
          <TabsContent value="changes" className="mt-3 rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Change</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.agent_changes.length === 0 && <Empty cols={4} text="No counselor changes." />}
                {data.agent_changes.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(c.created_at)}</TableCell>
                    <TableCell>
                      <Link to={`/enrollments/${c.enrollment}`} className="font-semibold hover:underline">
                        {c.name}
                      </Link>
                      <Sub>{c.course_name}</Sub>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge variant={c.gained ? "brand" : "secondary"}>{c.gained ? "Gained" : "Moved away"}</Badge>
                      <Sub>
                        {c.from_name ?? "—"} → {c.to_name ?? "—"}
                      </Sub>
                    </TableCell>
                    <TableCell className="max-w-64 min-w-40">
                      <p className="text-sm wrap-anywhere whitespace-pre-wrap">{c.reason}</p>
                      <Sub>{c.by_name}</Sub>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TabsContent>
        )}
      </Tabs>

      <div className="flex justify-end">
        <Button variant="outline" size="sm" asChild>
          <Link to={`/enrollments?agent=${agentKey}`}>All enrollments</Link>
        </Button>
      </div>
    </div>
  );
}

function AgentSheet({
  agent,
  params,
  showMoney,
  onClose,
}: {
  agent: number | "none" | null;
  params: AgentReportParams;
  showMoney: boolean;
  onClose: () => void;
}) {
  const { data, isLoading, isFetching } = useAgentDetail(agent, params);
  const a = data?.agent;
  const current = data && (data.agent?.id ?? "none") === agent;

  return (
    <Sheet open={agent != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle className="flex flex-wrap items-center gap-2 pr-6">
            {current ? (a?.name ?? "No counselor") : <Skeleton className="h-6 w-40" />}
            {current && a && !a.is_active && <Badge variant="outline">Inactive</Badge>}
          </SheetTitle>
          <SheetDescription>
            {current && a
              ? [a.designation, a.email, a.phone].filter(Boolean).join(" · ")
              : current
                ? "Sales and leads with no counselor"
                : " "}
          </SheetDescription>
        </SheetHeader>
        <SheetBody className={cn(isFetching && !isLoading && "opacity-70")}>
          {!current || isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-48 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : (
            <AgentBody data={data} showMoney={showMoney} />
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

/* ------------------------------------------------------------ page */

export default function AgentsPage() {
  const [period, setPeriod] = useState<Period>("this_month");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<number | "none" | null>(null);

  const params = useMemo<AgentReportParams>(
    () => periodRange(period, from, to),
    [period, from, to],
  );
  const { data, isLoading } = useAgentSales(params);
  const t = data?.totals;
  const showMoney = t ? t.sales_value != null : true;
  const rows = useMemo(() => data?.results ?? [], [data]);
  const showTarget = rows.some((r) => r.target != null);
  const q = search.trim().toLowerCase();
  const shown = q
    ? rows.filter((r) => [agentName(r), r.agent?.email, r.agent?.designation].some((v) => v?.toLowerCase().includes(q)))
    : rows;

  const top: MeterRow[] = useMemo(() => {
    const value = (r: AgentRow) => (showMoney ? Number(r.sales_value ?? 0) : r.sales);
    const list = rows.filter((r) => value(r) > 0).sort((a, b) => value(b) - value(a));
    const total = list.reduce((n, r) => n + value(r), 0);
    return list.slice(0, 6).map((r) => ({
      label: agentName(r),
      value: value(r),
      share: total ? Math.round((value(r) / total) * 100) : 0,
      muted: !r.agent,
    }));
  }, [rows, showMoney]);

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Counselor report</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {period === "custom" && (
            <DateRange from={from} to={to} onFromChange={setFrom} onToChange={setTo} className="flex-wrap" />
          )}
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger className="w-40" aria-label="Period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Sales" value={t?.sales} sub={t && count(t.students, "student")} loading={isLoading} />
        {showMoney && (
          <Kpi
            label="Sales value"
            value={t && money(t.sales_value)}
            sub={t && `Avg ${money(t.average_sale)}`}
            loading={isLoading}
          />
        )}
        {showMoney && (
          <Kpi
            label="Collected"
            value={t && money(t.collected)}
            sub={t && `Net ${money(t.net_collected)}`}
            loading={isLoading}
          />
        )}
        <Kpi
          label="Refunds"
          value={t && (showMoney ? money(t.refunded) : t.refunds)}
          sub={
            t &&
            (showMoney
              ? `${count(t.refunds, "refund")} · ${count(t.refunded_students, "student")}`
              : count(t.refunded_students, "student"))
          }
          loading={isLoading}
          tone={t && t.refunds > 0 ? "bad" : undefined}
        />
        <Kpi
          label="Lost sales"
          value={t?.lost}
          sub={t && showMoney ? money(t.lost_value) : undefined}
          loading={isLoading}
          tone={t && t.lost > 0 ? "bad" : undefined}
        />
        {showMoney ? (
          <Kpi
            label="Owed"
            value={t && money(t.owed)}
            sub={t && count(t.owing_students, "student")}
            loading={isLoading}
          />
        ) : (
          <Kpi label="Pending" value={t?.pending} loading={isLoading} />
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="min-w-0 gap-3 py-5">
          <CardHeader>
            <CardTitle className="text-base">Sales</CardTitle>
            <CardDescription>{data?.trend.by === "month" ? "By month" : "By day"}</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : (
              <DailyBarChart data={trendData(data?.trend)} unit={["sale", "sales"]} emptyText="No sales." />
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0 gap-3 py-5">
          <CardHeader>
            <CardTitle className="text-base">{showMoney ? "Sales value by counselor" : "Sales by counselor"}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-44 w-full" />
            ) : top.length ? (
              <MeterList rows={top} format={showMoney ? (v) => formatNPR(v) : undefined} />
            ) : (
              <p className="text-muted-foreground text-sm">No sales.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="bg-card min-w-0 overflow-hidden rounded-xl border">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <p className="font-headline font-semibold">Counselors</p>
          <div className="relative w-full max-w-xs">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search counselors"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <AgentsTable
          rows={shown}
          totals={q ? undefined : t}
          loading={isLoading}
          showMoney={showMoney}
          showTarget={showTarget}
          onOpen={setOpen}
        />
      </div>

      <AgentSheet agent={open} params={params} showMoney={showMoney} onClose={() => setOpen(null)} />
    </div>
  );
}
