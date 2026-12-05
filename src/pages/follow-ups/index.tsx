import { CalendarClock, Check, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { CopyText } from "@/components/copy-text";
import { OriginBadge } from "@/components/origin-badge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListPager } from "@/components/list-pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type FollowUpRow, useFollowUps } from "@/hooks/use-followups";
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import { FilterDate, FilterSelect } from "@/pages/leads/components/lead-filters";
import { KEY_ORIGINS, ORIGINS } from "@/lib/lead-origin";
import { formatDue, formatPhone, relativeToToday, splitFollowUp } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { ApiLeadOrigin } from "@/types/leads-api";
import { type CompleteTarget, CompleteFollowUpDialog } from "./complete-follow-up-dialog";
import { type FollowUpTarget, FollowUpPanel } from "./follow-up-panel";
import { ScheduleFollowUpDialog } from "./schedule-follow-up-dialog";

const BUCKETS = [
  { key: "overdue", label: "Overdue", tone: "text-destructive" },
  { key: "today", label: "Due today", tone: "text-amber-600 dark:text-amber-400" },
  { key: "upcoming", label: "Upcoming", tone: "text-brand" },
] as const;

type View = "all" | "overdue" | "today" | "tomorrow" | "upcoming";

function FollowUpItem({
  row,
  canComplete,
  active,
  onOpen,
  onComplete,
}: {
  row: FollowUpRow;
  canComplete: boolean;
  active: boolean;
  onOpen: () => void;
  onComplete: () => void;
}) {
  const overdue = row.bucket === "overdue";
  const canAct = canComplete && row.leadApiId != null && row.followupId != null;
  const key = row.origin && KEY_ORIGINS.includes(row.origin);
  return (
    <div
      className={cn(
        "hover:bg-accent/50 relative flex items-center gap-3 px-4 py-3 transition-colors",
        active && "bg-brand-fixed-dim/10",
      )}
    >
      {key && row.origin && (
        <span className={cn("absolute inset-y-0 left-0 w-1", ORIGINS[row.origin].accent)} aria-hidden />
      )}
      {/* The whole area opens the follow-up; the username's copy button sits above it. */}
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${row.leadName}`}
          className="absolute inset-0 cursor-pointer"
        />
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
          {row.name && <span className="min-w-0 truncate">{row.name}</span>}
          <OriginBadge origin={row.origin} sourceName={row.sourceName} />
          {row.payment && <Badge variant="warning">Payment</Badge>}
        </p>
        <div className="text-muted-foreground flex min-w-0 items-center gap-1 text-xs">
          <span className="truncate">{[row.purpose ?? "Follow-up", row.courseName].filter(Boolean).join(" · ")}</span>
          {row.phone && (
            <>
              <span>·</span>
              <CopyText
                text={row.phone}
                display={formatPhone(row.phone)}
                label="Phone"
                className="relative shrink-0"
              />
            </>
          )}
          {row.username && (
            <>
              <span>·</span>
              <CopyText text={row.username} label="Username" className="relative" />
            </>
          )}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className={cn("text-sm font-medium", overdue && "text-destructive")}>
          {relativeToToday(row.dueAt)}
        </p>
        <p className="text-muted-foreground text-xs">{formatDue(row.dueAt)}</p>
      </div>
      {row.assignedToName && (
        <p className="text-muted-foreground hidden w-28 shrink-0 truncate text-right text-xs lg:block">
          {row.assignedToName}
        </p>
      )}
      {canAct && (
        <Button size="sm" variant="outline" onClick={onComplete}>
          <Check /> Complete
        </Button>
      )}
    </div>
  );
}

export default function FollowUpsPage() {
  const { can } = useRole();
  const canComplete = can("followups.complete");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("all");
  const [kind, setKind] = useState<"all" | "payment" | "other">("all");
  const [date, setDate] = useState("");
  const [course, setCourse] = useState("all");
  const [origin, setOrigin] = useState<ApiLeadOrigin | "">("");
  const coursesQ = useCourses(1, 100, "");
  const courseOptions = (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The follow-up open in the side panel; a link can open one (?followup=&lead=).
  const [params, setParams] = useSearchParams();
  const linked = Number(params.get("followup"));
  const linkedLead = Number(params.get("lead"));
  const [panel, setPanel] = useState<FollowUpTarget | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  // Also when a notification is clicked while this page is open.
  useEffect(() => {
    if (!linked || !linkedLead) return;
    setPanel({ leadId: String(linkedLead), leadApiId: linkedLead, followupId: linked });
    setPanelOpen(true);
  }, [linked, linkedLead]);
  function openPanel(row: FollowUpRow) {
    if (row.leadApiId == null || row.followupId == null) return;
    setPanel({ leadId: row.leadId, leadApiId: row.leadApiId, followupId: row.followupId });
    setPanelOpen(true);
  }
  const [completing, setCompleting] = useState<CompleteTarget | null>(null);
  function completeRow(row: FollowUpRow) {
    if (row.leadApiId == null || row.followupId == null) return;
    setCompleting({
      leadApiId: row.leadApiId,
      followupId: row.followupId,
      leadName: row.leadName,
      purpose: row.purpose,
      time: splitFollowUp(row.dueAt).time,
      isConverted: row.isConverted,
      statusId: row.statusId,
      courseId: row.courseId,
    });
  }
  function closePanel() {
    setPanelOpen(false);
    if (params.has("followup")) {
      params.delete("followup");
      params.delete("lead");
      setParams(params, { replace: true });
    }
  }
  const { rows, count, counts, isLoading } = useFollowUps({
    page,
    pageSize,
    search,
    due: view === "all" ? undefined : view,
    kind: kind === "all" ? undefined : kind,
    date,
    course: course === "all" ? undefined : course,
    origin: origin || undefined,
  });

  // This page's rows, grouped; the section counts are for every page.
  const grouped = {
    overdue: rows.filter((r) => r.bucket === "overdue"),
    today: rows.filter((r) => r.bucket === "today"),
    upcoming: rows.filter((r) => r.bucket === "upcoming"),
  };
  // Tomorrow is part of upcoming.
  const sections =
    view === "tomorrow"
      ? [{ key: "upcoming" as const, label: "Tomorrow", tone: "text-brand", count: counts.tomorrow ?? 0 }]
      : BUCKETS.filter((b) => view === "all" || b.key === view).map((b) => ({ ...b, count: counts[b.key] }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Follow-ups</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Scheduled touchpoints across all leads, soonest first.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3">
          <Tabs
            value={view}
            onValueChange={(v) => {
              setView(v as View);
              if (v !== "all") setDate("");
              setPage(1);
            }}
          >
            <TabsList>
              <TabsTrigger value="all">All ({counts.total})</TabsTrigger>
              <TabsTrigger value="overdue">Overdue ({counts.overdue})</TabsTrigger>
              <TabsTrigger value="today">Today ({counts.today})</TabsTrigger>
              <TabsTrigger value="tomorrow">Tomorrow ({counts.tomorrow ?? 0})</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming ({counts.upcoming})</TabsTrigger>
            </TabsList>
          </Tabs>
          <FilterDate
            label="Date"
            value={date}
            onChange={(v) => {
              setDate(v);
              if (v) setView("all");
              setPage(1);
            }}
          />
          <FilterSelect
            label="Course"
            value={course}
            onChange={(v) => {
              setCourse(v);
              setPage(1);
            }}
            allLabel="All courses"
            options={courseOptions}
          />
          <Select
              value={kind}
              onValueChange={(v) => {
                setKind(v as typeof kind);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 rounded-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="payment">Payment</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          {canComplete && (
            <Button size="sm" variant="outline" onClick={() => setPickerOpen(true)}>
              <Plus /> Add follow-up
            </Button>
          )}
        </div>
        <div className="relative max-w-sm min-w-[14rem] flex-1">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder="Search by lead, phone, purpose, or counselor"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="-mt-2 flex flex-wrap items-center gap-1.5">
        <Chip active={!origin} onClick={() => { setOrigin(""); setPage(1); }}>
          All leads
        </Chip>
        {KEY_ORIGINS.map((o) => {
          const Icon = ORIGINS[o].icon;
          return (
            <Chip
              key={o}
              active={origin === o}
              className={cn(origin === o && ORIGINS[o].badge)}
              onClick={() => {
                setOrigin(origin === o ? "" : o);
                setPage(1);
              }}
            >
              <span className={cn("size-2 rounded-full", ORIGINS[o].accent)} aria-hidden />
              <Icon /> {ORIGINS[o].label}
            </Chip>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : count === 0 ? (
        <div className="text-muted-foreground rounded-xl border border-dashed py-16 text-center">
          <CalendarClock className="mx-auto size-8 opacity-40" />
          <p className="mt-2 text-sm">
            {view === "all" && !date && course === "all" && !origin ? "No follow-ups scheduled." : "No follow-ups found."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {sections.map(({ key, label, tone, count: sectionCount }) => {
            const items = grouped[key];
            if (items.length === 0) return null;
            return (
              <section
                key={key}
                className="bg-card overflow-hidden rounded-lg border"
              >
                <div className="flex items-center justify-between border-b px-4 py-2.5">
                  <h2 className={cn("text-sm font-semibold", tone)}>{label}</h2>
                  <span className="text-muted-foreground text-xs font-medium">{sectionCount}</span>
                </div>
                <div className="divide-border divide-y">
                  {items.map((row) => (
                    <FollowUpItem
                      key={row.key}
                      row={row}
                      canComplete={canComplete}
                      active={panelOpen && panel?.followupId === row.followupId}
                      onOpen={() => openPanel(row)}
                      onComplete={() => completeRow(row)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          <ListPager
            page={page}
            pageSize={pageSize}
            count={count}
            noun="follow-ups"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </div>
      )}

      <FollowUpPanel target={panel} open={panelOpen} onClose={closePanel} />

      <CompleteFollowUpDialog open={completing != null} onClose={() => setCompleting(null)} target={completing} />

      <ScheduleFollowUpDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        allowLeadPick
      />
    </div>
  );
}
