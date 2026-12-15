import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Chip } from "@/components/chips";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import { useAuth } from "@/context/auth";
import { useBatches, useCourseBatchSummary, useDeleteBatch } from "@/hooks/use-batches";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { Batch, CourseBatchSummary } from "@/types";
import { durationText, slotTimes } from "@/lib/time-slots";
import { BatchDialog } from "./batch-dialog";
import { ConfirmDelete, RowMenu } from "./batch-bits";
import { CourseBatchDialog } from "./course-batch-dialog";

const PAGE_SIZE = 20;

export default function BatchesPage({ defaultTab = "course-batches" }: { defaultTab?: "course-batches" | "slots" }) {
  const { hasPerm } = useAuth();
  const navigate = useNavigate();
  const seesBatches = hasPerm("course.view_coursebatch");
  const tab = seesBatches ? defaultTab : "slots";
  const setTab = (next: "course-batches" | "slots") =>
    navigate(next === "slots" ? "/batches/shifts" : "/batches");

  return (
    <div className="space-y-6">
      <PageHeading />
      <Tabs value={tab} onValueChange={(v) => setTab(v as "course-batches" | "slots")}>
        <TabsList>
          {seesBatches && <TabsTrigger value="course-batches">Courses</TabsTrigger>}
          <TabsTrigger value="slots">Shifts</TabsTrigger>
        </TabsList>
        {seesBatches && (
          <TabsContent value="course-batches" className="mt-6">
            <CoursesTab canAdd={hasPerm("course.add_coursebatch")} />
          </TabsContent>
        )}
        <TabsContent value="slots" className="mt-6">
          <SlotsTab
            canAdd={hasPerm("course.add_batch")}
            canChange={hasPerm("course.change_batch")}
            canDelete={hasPerm("course.delete_batch")}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function PageHeading() {
  return (
    <div>
      <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Batches</h1>
    </div>
  );
}

/* ------------------------------------------------------------------- courses */

interface TabPerms {
  canAdd: boolean;
  canChange: boolean;
  canDelete: boolean;
}

const COURSE_TYPE: Record<string, string> = {
  course: "Course",
  master_class: "Master class",
  job_ready_program: "Job ready program",
};

/** Every course as a card with its batches counted; a card opens the course's batches. */
function CoursesTab({ canAdd }: { canAdd: boolean }) {
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<"with" | "all" | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const summaryQ = useCourseBatchSummary();
  const all = summaryQ.data ?? [];
  const withBatches = all.filter((c) => c.batches > 0);
  // Opens on courses that have batches; on every course when none has one yet.
  const view = show ?? (withBatches.length ? "with" : "all");
  const wanted = search.trim().toLowerCase();
  const list = (view === "with" ? withBatches : all).filter(
    (c) => !wanted || c.name.toLowerCase().includes(wanted),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-72">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search courses…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Chip active={view === "with"} onClick={() => setShow("with")}>
            With batches <span className="tabular-nums">{withBatches.length}</span>
          </Chip>
          <Chip active={view === "all"} onClick={() => setShow("all")}>
            All courses <span className="tabular-nums">{all.length}</span>
          </Chip>
        </div>
        {canAdd && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setFormOpen(true)}>
            <Plus /> New batch
          </Button>
        )}
      </div>

      {summaryQ.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="text-muted-foreground rounded-xl border border-dashed py-16 text-center text-sm">
          No courses found.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </div>
      )}

      <CourseBatchDialog open={formOpen} onClose={() => setFormOpen(false)} courseBatch={null} />
    </div>
  );
}

function CourseCard({ course: c }: { course: CourseBatchSummary }) {
  const kind = c.category_names.length ? c.category_names.join(" · ") : COURSE_TYPE[c.course_type] ?? "";
  return (
    <Link
      to={`/batches/course/${c.id}`}
      className="group focus-visible:ring-ring rounded-xl outline-none focus-visible:ring-2"
    >
      <Card
        className={cn(
          "h-full gap-4 p-5 transition-all group-hover:-translate-y-0.5 group-hover:shadow-md",
          c.batches === 0 && "bg-muted/30",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="bg-brand-fixed-dim/40 text-on-brand-fixed flex size-10 shrink-0 items-center justify-center rounded-lg">
            <BookOpen className="size-5" />
          </span>
          {c.running > 0 ? (
            <Badge variant="brand">{c.running} running</Badge>
          ) : c.upcoming > 0 ? (
            <Badge variant="outline">{c.upcoming} upcoming</Badge>
          ) : null}
        </div>
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-base leading-6 font-semibold">{c.name}</h3>
          <p className="text-muted-foreground mt-0.5 truncate text-sm">
            {[kind, formatNPR(Number(c.full_amount))].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="bg-muted/60 mt-auto grid grid-cols-3 divide-x rounded-lg py-2.5 text-center">
          <CardStat label="Batches" value={c.batches} />
          <CardStat label="Students" value={c.students} />
          <CardStat label="Closed" value={c.closed} />
        </div>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground truncate">
            {c.next_start ? `Next starts ${formatDate(c.next_start)}` : c.batches ? "No upcoming batch" : "No batches yet"}
          </span>
          <ArrowRight className="text-muted-foreground group-hover:text-brand size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
        </div>
      </Card>
    </Link>
  );
}

function CardStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-lg leading-6 font-semibold tabular-nums">{value}</p>
      <p className="text-muted-foreground text-xs">{label}</p>
    </div>
  );
}

/* -------------------------------------------------------------------- shifts */

function SlotsTab({ canAdd, canChange, canDelete }: TabPerms) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Batch | null>(null);
  const [deleting, setDeleting] = useState<Batch | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = useBatches({
    page,
    page_size: PAGE_SIZE,
    search: debounced || undefined,
  });
  const del = useDeleteBatch();

  const rows = data?.results ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative max-w-sm min-w-[16rem]">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder="Search shifts…"
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {canAdd && (
          <Button aria-keyshortcuts="N"
            variant="brand"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus /> New shift
          </Button>
        )}
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={5}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-10 text-center">
                  No shifts found.
                </TableCell>
              </TableRow>
            )}
            {rows.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-semibold">{b.name}</TableCell>
                <TableCell className="text-muted-foreground">{slotTimes(b) ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{durationText(b.duration_minutes)}</TableCell>
                <TableCell>
                  <Badge variant={b.is_active ? "brand" : "secondary"}>
                    {b.is_active ? "Active" : "Inactive"}
                  </Badge>
                </TableCell>
                <TableCell>
                  {(canChange || canDelete) && (
                    <RowMenu
                      onEdit={
                        canChange
                          ? () => {
                              setEditing(b);
                              setFormOpen(true);
                            }
                          : undefined
                      }
                      onDelete={canDelete ? () => setDeleting(b) : undefined}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <Pager
          page={page}
          count={data?.count ?? 0}
          shown={rows.length}
          noun="shifts"
          onPage={setPage}
        />
      </div>

      <BatchDialog open={formOpen} onClose={() => setFormOpen(false)} batch={editing} />

      <ConfirmDelete
        name={deleting?.name}
        description="This cannot be undone."
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) del.mutate(deleting.id);
          setDeleting(null);
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------- shared */

function Pager({
  page,
  count,
  shown,
  noun,
  onPage,
}: {
  page: number;
  count: number;
  shown: number;
  noun: string;
  onPage: (next: number) => void;
}) {
  if (count <= PAGE_SIZE) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">
        Showing {shown} of {count} {noun}
      </span>
      <div className="flex items-center gap-2">
        <Button aria-keyshortcuts="[" aria-label="Previous page" variant="ghost" size="icon" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <span className="text-muted-foreground text-sm">
          {page} / {totalPages}
        </span>
        <Button aria-keyshortcuts="]" aria-label="Next page"
          variant="ghost"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
