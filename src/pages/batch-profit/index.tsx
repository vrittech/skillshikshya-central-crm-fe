import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ExternalLink, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { DateRange } from "@/components/date-range";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useCourseBatch } from "@/hooks/use-batches";
import { useBatchProfit } from "@/hooks/use-reports";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { BatchMoneyPanel } from "@/pages/batches/batch-money-panel";
import type { BatchProfitCourse, BatchProfitParams, BatchProfitRow } from "@/types/reports-api";

type Status = NonNullable<BatchProfitParams["status"]>;

const STATUSES: { value: Status; label: string }[] = [
  { value: "running", label: "Running" },
  { value: "upcoming", label: "Upcoming" },
  { value: "closed", label: "Closed" },
];

const STATUS_BADGE: Record<Status, "brand" | "outline" | "secondary"> = {
  upcoming: "outline",
  running: "brand",
  closed: "secondary",
};

function money(value: string | null | undefined) {
  return formatNPR(Number(value ?? 0));
}

function Kpi({
  label,
  value,
  loading,
  loss,
  hint,
}: {
  label: string;
  value: string | number | undefined;
  loading: boolean;
  loss?: boolean;
  /** A small line under the value, e.g. what the costs include. */
  hint?: string | null;
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">{label}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className={cn("text-2xl font-semibold tabular-nums", loss && "text-destructive")}>{value ?? 0}</p>
            {hint && <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">{hint}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Profit as a percent of collected: green at 0 or more, red below. Nothing collected: "No margin". */
function MarginBadge({ margin }: { margin: string | null }) {
  if (margin == null) return <Badge variant="outline">No margin</Badge>;
  const loss = Number(margin) < 0;
  return (
    <Badge
      variant={loss ? "destructive" : "outline"}
      className={cn("tabular-nums", !loss && "border-emerald-200 bg-emerald-50 text-emerald-700")}
    >
      {margin}% margin
    </Badge>
  );
}

/** Collected, costs and profit in the card's grey strip. */
function MoneyStrip({ collected, costs, profit }: { collected: string; costs: string; profit: string }) {
  return (
    <div className="bg-muted/60 grid grid-cols-3 divide-x rounded-lg py-2.5 text-center">
      {[
        { label: "Collected", value: collected },
        { label: "Costs", value: costs },
        { label: "Profit", value: profit, loss: Number(profit) < 0 },
      ].map((f) => (
        <div key={f.label} className="min-w-0 px-1">
          <p className={cn("truncate text-sm leading-6 font-semibold tabular-nums", f.loss && "text-destructive")}>
            {money(f.value)}
          </p>
          <p className="text-muted-foreground text-xs">{f.label}</p>
        </div>
      ))}
    </div>
  );
}

function CourseCard({ course: c, onOpen }: { course: BatchProfitCourse; onOpen: () => void }) {
  const counts = STATUSES.filter((s) => c.by_status[s.value]).map(
    (s) => `${c.by_status[s.value]} ${s.label.toLowerCase()}`,
  );
  return (
    <Card
      role="link"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className="group focus-visible:ring-ring h-full cursor-pointer gap-4 p-5 transition-all outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="bg-brand-fixed-dim/40 text-on-brand-fixed flex size-10 shrink-0 items-center justify-center rounded-lg">
          <BookOpen className="size-5" />
        </span>
        <MarginBadge margin={c.margin} />
      </div>
      <div className="min-w-0">
        <h3 className="line-clamp-2 text-base leading-6 font-semibold">{c.course_name}</h3>
        <p className="text-muted-foreground mt-0.5 truncate text-sm">
          {c.batches} {c.batches === 1 ? "batch" : "batches"}
          {counts.length ? ` · ${counts.join(" · ")}` : ""}
        </p>
      </div>
      <div className="mt-auto">
        <MoneyStrip collected={c.collected} costs={c.costs} profit={c.profit} />
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground truncate tabular-nums">
          {c.students} {c.students === 1 ? "student" : "students"} · {money(c.owed)} due
        </span>
        <ArrowRight className="text-muted-foreground group-hover:text-brand size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Card>
  );
}

function BatchCard({ row: r, onOpen }: { row: BatchProfitRow; onOpen: () => void }) {
  const atClose = r.at_close && Number(r.at_close.profit) !== Number(r.profit) ? r.at_close.profit : null;
  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === "Enter" && onOpen()}
      className={cn(
        "focus-visible:ring-ring h-full cursor-pointer gap-4 p-5 transition-all outline-none hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2",
        r.status === "closed" && "bg-muted/30",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xl leading-7 font-semibold tracking-[-0.4px] tabular-nums">
            {r.batch_number ? `Batch ${r.batch_number}` : r.coursebatch_id}
          </p>
          <p className="text-muted-foreground truncate text-sm">{r.name}</p>
        </div>
        <Badge variant={STATUS_BADGE[r.status]}>{r.status_display}</Badge>
      </div>
      <div className="text-muted-foreground space-y-1.5 text-sm">
        <p className="flex items-center gap-2">
          <CalendarDays className="size-4 shrink-0" />
          <span className="truncate">
            {r.start_date ? formatDate(r.start_date) : "No start date"}
            {r.end_date ? ` → ${formatDate(r.end_date)}` : ""}
          </span>
        </p>
        <p className="tabular-nums">
          {r.students} {r.students === 1 ? "student" : "students"} · fees {money(r.fees)} · {money(r.owed)} due
        </p>
      </div>
      <div className="mt-auto space-y-2">
        <MoneyStrip collected={r.collected} costs={r.costs} profit={r.profit} />
        {Number(r.mentor_costs ?? 0) > 0 && (
          <p className="text-muted-foreground text-xs tabular-nums">Costs include mentors {money(r.mentor_costs)}</p>
        )}
        <div className="flex items-center justify-between gap-2">
          <MarginBadge margin={r.margin} />
          {atClose != null && (
            <span className="text-muted-foreground text-xs tabular-nums">Profit at close {money(atClose)}</span>
          )}
        </div>
      </div>
    </Card>
  );
}

/** A batch's money (figures, costs, close history) in a side sheet. */
function MoneySheet({ batchId, onClose }: { batchId: number | null; onClose: () => void }) {
  const { hasPerm } = useAuth();
  const { data: batch, isLoading } = useCourseBatch(batchId);
  return (
    <Sheet open={batchId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-2xl" aria-describedby={undefined}>
        <SheetHeader className="pr-14">
          <SheetTitle>{batch ? batch.name : "Batch money"}</SheetTitle>
          {batch && (
            <Link
              to={`/batches/${batch.id}`}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
            >
              {batch.course_name} · open the batch <ExternalLink className="size-3.5" />
            </Link>
          )}
        </SheetHeader>
        <SheetBody>
          {isLoading || !batch ? (
            <Skeleton className="h-64 w-full rounded-lg" />
          ) : (
            <BatchMoneyPanel
              batch={batch}
              canAddCost={hasPerm("course.add_batchcost")}
              canVoidCost={hasPerm("course.change_batchcost")}
              canClose={hasPerm("course.change_coursebatch")}
            />
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

/** Batch profit: course cards, then a course's batch cards, then a batch's money. */
export default function BatchProfitPage() {
  const [params, setParams] = useSearchParams();
  const courseId = params.get("course") ? Number(params.get("course")) : null;
  const [status, setStatus] = useState<Status | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [openBatch, setOpenBatch] = useState<number | null>(null);
  const query = useMemo(
    () => ({
      status: status === "all" ? undefined : status,
      start_date: from || undefined,
      end_date: to || undefined,
    }),
    [status, from, to],
  );
  const { data, isLoading } = useBatchProfit(query);
  const courses = data?.courses ?? [];
  const course = courseId != null ? courses.find((c) => c.course === courseId) : undefined;
  const wanted = search.trim().toLowerCase();

  const openCourse = (id: number | null) => {
    setSearch("");
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (id == null) next.delete("course");
        else next.set("course", String(id));
        return next;
      },
    );
  };

  // The figures on top: every batch, or the open course's.
  const s = courseId != null ? course : data?.summary;
  // Mentor payments inside the costs: the report's total, or the open course's batches added up.
  const mentorCosts =
    courseId != null
      ? (data?.results ?? []).filter((r) => r.course === courseId).reduce((t, r) => t + Number(r.mentor_costs ?? 0), 0)
      : Number(data?.summary?.mentor_costs ?? 0);
  const shownCourses = courses.filter((c) => !wanted || c.course_name.toLowerCase().includes(wanted));
  const shownBatches = (data?.results ?? []).filter(
    (r) =>
      r.course === courseId &&
      (!wanted ||
        r.name.toLowerCase().includes(wanted) ||
        (r.batch_number ?? "").toLowerCase().includes(wanted) ||
        r.coursebatch_id.toLowerCase().includes(wanted)),
  );

  return (
    <div className="space-y-6">
      {courseId != null && (
        <button
          type="button"
          onClick={() => openCourse(null)}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" /> All courses
        </button>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">
            {courseId != null ? (course?.course_name ?? "Course") : "Batch profit"}
          </h1>
          {course && <MarginBadge margin={course.margin} />}
        </div>
        <DateRange
          from={from}
          to={to}
          onFromChange={setFrom}
          onToChange={setTo}
          fromLabel="Starts on or after"
          toLabel="Starts on or before"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Collected" value={s && money(s.collected)} loading={isLoading} />
        <Kpi
          label="Costs"
          value={s && money(s.costs)}
          loading={isLoading}
          hint={mentorCosts > 0 ? `Mentors ${formatNPR(mentorCosts)}` : null}
        />
        <Kpi label="Profit" value={s && money(s.profit)} loading={isLoading} loss={!!s && Number(s.profit) < 0} />
        <Kpi label="Due" value={s && money(s.owed)} loading={isLoading} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-72">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder={courseId != null ? "Search batches…" : "Search courses…"}
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Status">
          <Chip active={status === "all"} onClick={() => setStatus("all")}>
            All
          </Chip>
          {STATUSES.map((st) => (
            <Chip key={st.value} active={status === st.value} onClick={() => setStatus(st.value)}>
              {st.label}
            </Chip>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      ) : data?.error ? (
        <Empty>{data.error}</Empty>
      ) : courseId == null ? (
        shownCourses.length === 0 ? (
          <Empty>No courses.</Empty>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {shownCourses.map((c) => (
              <CourseCard key={c.course} course={c} onOpen={() => openCourse(c.course)} />
            ))}
          </div>
        )
      ) : shownBatches.length === 0 ? (
        <Empty>No batches.</Empty>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shownBatches.map((r) => (
            <BatchCard key={r.batch} row={r} onOpen={() => setOpenBatch(r.batch)} />
          ))}
        </div>
      )}

      <MoneySheet batchId={openBatch} onClose={() => setOpenBatch(null)} />
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted-foreground rounded-xl border border-dashed py-16 text-center text-sm">{children}</div>
  );
}
