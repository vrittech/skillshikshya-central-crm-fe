import {
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  List,
  Mail,
  Phone,
  RefreshCw,
  Search,
  UserPlus,
  Video,
} from "lucide-react";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useLeadSources } from "@/hooks/use-lead-config";
import {
  useBookingTypes,
  useBookings,
  useCalendarBookings,
  useCounselingSummary,
  useFollowBookings,
  useRefreshCounseling,
} from "@/hooks/use-online-counseling";
import { apiErrorMessage } from "@/lib/api";
import { formatPhone, initialsOf } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { HostFilter } from "@/services/online-counseling.service";
import type {
  Booking,
  BookingStatus,
  BookingType,
  CounselingSummary,
  CounselingView,
} from "@/types/online-counseling";
import { ErrorState } from "@/components/states/error-state";

/* ------------------------------------------------------------ time helpers */

const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true });
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short" });
const DAY_YEAR = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const DATETIME = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dateKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayKey(iso: string) {
  return dateKey(new Date(iso));
}

function addDays(d: Date, days: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

function today() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
function ago(iso: string, now: number) {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

/** The clock, ticking once a minute, for "5 min ago". */
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round(
    (new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
      new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) /
      86_400_000,
  );
  if (diff === 0) return `Today · ${DAY.format(d)}`;
  if (diff === 1) return `Tomorrow · ${DAY.format(d)}`;
  if (diff === -1) return `Yesterday · ${DAY.format(d)}`;
  return d.getFullYear() === today.getFullYear() ? DAY.format(d) : DAY_YEAR.format(d);
}

/** "in 25 min", "in 3 h", "in 2 days", "now". */
function fromNow(iso: string) {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (minutes <= 0) return "now";
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.round(hours / 24);
  return `in ${days} ${days === 1 ? "day" : "days"}`;
}

/** The booker's own time, when they booked from another time zone. */
function theirTime(booking: Booking) {
  if (!booking.timezone || booking.timezone === HERE) return null;
  try {
    const t = new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: booking.timezone,
    }).format(new Date(booking.starts_at));
    return `${t} ${booking.timezone.replace(/_/g, " ")}`;
  } catch {
    return null;
  }
}

function price(type: BookingType) {
  if (!type.price) return "Free";
  return `${type.currency_code} ${type.price.toLocaleString("en-IN")}`;
}

function copy(text: string) {
  void navigator.clipboard?.writeText(text);
  toast.success("Link copied");
}

/* ------------------------------------------------------------ small parts */

const STATUS: Record<BookingStatus, { label: string; className: string }> = {
  live: { label: "Now", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
  upcoming: { label: "Upcoming", className: "bg-brand-fixed-dim/20 text-brand-container" },
  done: { label: "Done", className: "bg-muted text-muted-foreground" },
  cancelled: { label: "Cancelled", className: "bg-destructive/10 text-destructive" },
};

function StatusPill({ status }: { status: BookingStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium", s.className)}>
      {status === "live" && <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />}
      {s.label}
    </span>
  );
}

function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: number | undefined;
  hint?: ReactNode;
  tone?: "warn";
}) {
  return (
    <div className="bg-card min-w-0 px-4 py-3">
      <p className="text-muted-foreground truncate text-xs">{label}</p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <span
          className={cn(
            "text-xl font-semibold tabular-nums",
            tone === "warn" && (value ?? 0) > 0 && "text-amber-600 dark:text-amber-400",
          )}
        >
          {value ?? 0}
        </span>
        {hint}
      </p>
    </div>
  );
}

function Stats({ counts }: { counts: CounselingSummary["counts"] | undefined }) {
  return (
    <div className="bg-border grid grid-cols-2 gap-px overflow-hidden rounded-xl border sm:grid-cols-4">
      <Stat
        label="Today"
        value={counts?.today}
        hint={
          !!counts?.live && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" />
              {counts.live} now
            </span>
          )
        }
      />
      <Stat label="Next 7 days" value={counts?.next_7_days} />
      <Stat label="Upcoming" value={counts?.upcoming} />
      <Stat label="Not in leads" value={counts?.no_lead} tone="warn" />
    </div>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "bg-brand/10 text-brand grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** Who hosts a booking when TidyCal doesn't say: the account owner, for a personal account. */
const DefaultHost = createContext("");

/** One colour per counselor, the same everywhere on the page. Not purple: that is the booker. */
const COUNSELOR_TONES = [
  { avatar: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300", dot: "bg-sky-500" },
  { avatar: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300", dot: "bg-amber-500" },
  { avatar: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300", dot: "bg-rose-500" },
  { avatar: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300", dot: "bg-teal-500" },
  { avatar: "bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-300", dot: "bg-orange-500" },
  { avatar: "bg-slate-200 text-slate-700 dark:bg-slate-500/25 dark:text-slate-300", dot: "bg-slate-500" },
  { avatar: "bg-pink-100 text-pink-700 dark:bg-pink-500/20 dark:text-pink-300", dot: "bg-pink-500" },
  { avatar: "bg-lime-100 text-lime-800 dark:bg-lime-500/20 dark:text-lime-300", dot: "bg-lime-600" },
];

function toneFor(key: number | string) {
  const n = typeof key === "number" ? key : [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return COUNSELOR_TONES[n % COUNSELOR_TONES.length];
}

/** The booking's counselor: TidyCal's host, or the account owner on a personal account. */
function useCounselor(booking: Booking) {
  const fallback = useContext(DefaultHost);
  const first = booking.hosts[0];
  const name = booking.hosts.map((h) => h.name).join(", ") || fallback;
  if (!name) return null;
  return { name, first: first?.name || name, tone: toneFor(first?.id ?? name) };
}

type CounselorInfo = NonNullable<ReturnType<typeof useCounselor>>;

function CounselorAvatar({ counselor, className }: { counselor: CounselorInfo; className?: string }) {
  return <Avatar name={counselor.first} className={cn(counselor.tone.avatar, className)} />;
}

/** Small: a coloured avatar and the name, for one line of text. */
function CounselorTag({ counselor, className }: { counselor: CounselorInfo; className?: string }) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)} title="Counselor">
      <CounselorAvatar counselor={counselor} className="size-5 text-[9px]" />
      <span className="text-foreground truncate font-medium">{counselor.name}</span>
    </span>
  );
}

/** Large: labelled, for a card. */
function CounselorBlock({ counselor, className }: { counselor: CounselorInfo; className?: string }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <CounselorAvatar counselor={counselor} className="size-8 text-[11px]" />
      <div className="min-w-0">
        <p className="text-muted-foreground text-[11px] leading-tight">Counselor</p>
        <p className="truncate text-sm font-medium">{counselor.name}</p>
      </div>
    </div>
  );
}

/** Opens the New lead form filled in from the booking, with the Online counseling source. */
function useAddLead() {
  const navigate = useNavigate();
  const sources = useLeadSources();
  const counseling = sources.data?.results.find((s) => s.is_active && /counsel/i.test(s.name));
  return (booking: Booking) => {
    const when = DATETIME.format(new Date(booking.starts_at));
    const notes = [
      `Online counseling: ${when}${booking.booking_type ? ` (${booking.booking_type.title})` : ""}.`,
      ...booking.questions.map((q) => `${q.question}: ${q.answer}`),
    ].join("\n");
    navigate("/leads/new", {
      state: {
        prefill: {
          full_name: booking.name,
          email: booking.email,
          phone: booking.phone,
          notes,
          ...(counseling && { source: String(counseling.id) }),
        },
        ...(counseling && { prefillLabels: { source: counseling.name } }),
      },
    });
  };
}

function LeadChip({ booking, onAdd }: { booking: Booking; onAdd: (b: Booking) => void }) {
  if (booking.lead) {
    return (
      <Link
        to={`/leads/${booking.lead.id}`}
        className="bg-secondary hover:bg-secondary/80 inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[11px] font-medium"
      >
        {booking.lead.reference_number}
      </Link>
    );
  }
  return (
    <Button size="sm" variant="outline" className="h-7" onClick={() => onAdd(booking)}>
      <UserPlus /> Add lead
    </Button>
  );
}

/* ------------------------------------------------------------ booking row */

function BookingDetails({ booking, className }: { booking: Booking; className?: string }) {
  return (
    <div className={cn("bg-muted/40 grid min-w-0 grid-cols-1 gap-3 rounded-xl p-3 text-sm", className)}>
      {booking.questions.length > 0 && (
        <dl className="grid gap-2">
          {booking.questions.map((q, i) => (
            <div key={i}>
              <dt className="text-muted-foreground text-xs">{q.question}</dt>
              <dd className="whitespace-pre-wrap wrap-anywhere">{q.answer}</dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="text-muted-foreground grid gap-1 text-xs @md:grid-cols-2">
        {theirTime(booking) && (
          <div>
            <dt className="inline">Their time: </dt>
            <dd className="text-foreground inline">{theirTime(booking)}</dd>
          </div>
        )}
        {booking.created_at && (
          <div>
            <dt className="inline">Booked: </dt>
            <dd className="text-foreground inline">{DATETIME.format(new Date(booking.created_at))}</dd>
          </div>
        )}
        {booking.cancelled_at && (
          <div>
            <dt className="inline">Cancelled: </dt>
            <dd className="text-foreground inline">{DATETIME.format(new Date(booking.cancelled_at))}</dd>
          </div>
        )}
        {booking.lead && (
          <div>
            <dt className="inline">Lead: </dt>
            <dd className="text-foreground inline">
              {booking.lead.name}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}


function BookingRow({ booking, onAdd }: { booking: Booking; onAdd: (b: Booking) => void }) {
  const [open, setOpen] = useState(false);
  const who = booking.name || booking.email || "No name";
  const joinable = booking.meeting_url && (booking.status === "upcoming" || booking.status === "live");
  const their = theirTime(booking);
  const counselor = useCounselor(booking);
  const hasMore = booking.questions.length > 0 || !!their || !!booking.created_at;

  return (
    <li className={cn("@container px-4 py-3 sm:px-5", booking.status === "live" && "bg-emerald-500/5")}>
      <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="w-20 shrink-0 pt-0.5">
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              booking.status === "cancelled" && "text-muted-foreground line-through",
            )}
          >
            {TIME.format(new Date(booking.starts_at))}
          </p>
          {booking.duration_minutes != null && (
            <p className="text-muted-foreground text-xs">{booking.duration_minutes} min</p>
          )}
        </div>

        <div className="flex min-w-0 flex-1 basis-56 items-start gap-3">
          <Avatar name={who} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-semibold">{who}</p>
              {(booking.status === "live" || booking.status === "cancelled") && (
                <StatusPill status={booking.status} />
              )}
            </div>
            {booking.booking_type && (
              <p className="text-muted-foreground truncate text-xs">{booking.booking_type.title}</p>
            )}
            {counselor && <CounselorTag counselor={counselor} className="my-1 max-w-full text-xs @3xl:hidden" />}
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              {booking.email && (
                <a
                  href={`mailto:${booking.email}`}
                  className="hover:text-foreground inline-flex min-w-0 items-center gap-1 wrap-anywhere"
                >
                  <Mail className="size-3" />
                  {booking.email}
                </a>
              )}
              {booking.phone && (
                <a href={`tel:${booking.phone}`} className="hover:text-foreground inline-flex items-center gap-1">
                  <Phone className="size-3" />
                  {formatPhone(booking.phone)}
                </a>
              )}
            </div>
          </div>
        </div>

        {counselor && <CounselorBlock counselor={counselor} className="hidden w-48 shrink-0 @3xl:flex" />}

        <div className="flex shrink-0 items-center gap-2">
          <LeadChip booking={booking} onAdd={onAdd} />
          {joinable && (
            <Button asChild size="sm" variant={booking.status === "live" ? "brand" : "outline"} className="h-7">
              <a href={booking.meeting_url} target="_blank" rel="noreferrer">
                <Video /> Join
              </a>
            </Button>
          )}
          {hasMore && (
            <Button
              size="icon"
              variant="ghost"
              className="size-7"
              aria-label={open ? "Hide details" : "Show details"}
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
            </Button>
          )}
        </div>
      </div>

      {open && <BookingDetails booking={booking} className="mt-3 @lg:ml-24" />}
    </li>
  );
}

/* ------------------------------------------------------------ the list */

const EMPTY: Record<CounselingView, string> = {
  upcoming: "No upcoming sessions.",
  past: "No past sessions.",
  cancelled: "No cancelled sessions.",
};

function BookingList({ view, search, host }: { view: CounselingView; search: string; host: HostFilter }) {
  const query = useBookings(view, host, true);
  const onAdd = useAddLead();
  const rows = useMemo(() => {
    const all = query.data?.pages.flatMap((p) => p.results) ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return all;
    return all.filter((b) =>
      [b.name, b.email, b.phone, b.booking_type?.title, b.lead?.reference_number, ...b.hosts.map((h) => h.name)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [query.data, search]);

  const groups = useMemo(() => {
    const out: { key: string; label: string; items: Booking[] }[] = [];
    for (const b of rows) {
      const key = dayKey(b.starts_at);
      const last = out[out.length - 1];
      if (last && last.key === key) last.items.push(b);
      else out.push({ key, label: dayLabel(b.starts_at), items: [b] });
    }
    return out;
  }, [rows]);

  if (query.isLoading) {
    return (
      <div className="space-y-3 p-5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-4">
            <Skeleton className="h-9 w-16" />
            <Skeleton className="size-9 rounded-full" />
            <Skeleton className="h-9 flex-1" />
          </div>
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <ErrorState
        className="m-4"
        description={apiErrorMessage(query.error, "Couldn't load the sessions.")}
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (groups.length === 0) {
    return (
      <p className="text-muted-foreground py-12 text-center text-sm">
        {search.trim() ? "No sessions match." : EMPTY[view]}
      </p>
    );
  }

  return (
    <div className={cn("transition-opacity", query.isPlaceholderData && "opacity-60")}>
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="bg-neutral-50 sticky top-0 z-10 flex items-center justify-between border-y px-5 py-1.5 font-general-sans text-xs font-medium tracking-wide text-neutral-500 uppercase">
            <span>{g.label}</span>
            <span className="font-normal normal-case">
              {g.items.length} {g.items.length === 1 ? "session" : "sessions"}
            </span>
          </h3>
          <ul className="divide-y">
            {g.items.map((b) => (
              <BookingRow key={b.id} booking={b} onAdd={onAdd} />
            ))}
          </ul>
        </section>
      ))}
      {query.hasNextPage && (
        <div className="border-t p-3 text-center">
          <Button loading={query.isFetchingNextPage}
            variant="ghost"
            size="sm"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ the calendar */

const CHIP: Record<BookingStatus, string> = {
  live: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200",
  upcoming: "bg-brand-fixed-dim/20 text-brand-container",
  done: "bg-muted text-muted-foreground",
  cancelled: "text-muted-foreground line-through",
};
const CHIPS_PER_DAY = 3;

/** "3pm", "3:30pm": short enough for a calendar day. */
function shortTime(iso: string) {
  const d = new Date(iso);
  const hour = d.getHours() % 12 || 12;
  const minutes = d.getMinutes();
  return `${hour}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""}${d.getHours() < 12 ? "am" : "pm"}`;
}

/** The weeks around a month, Sunday to Saturday: [start, end) and every day between. */
function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const start = addDays(first, -first.getDay());
  const end = addDays(last, 7 - last.getDay());
  const days: Date[] = [];
  for (let d = start; d < end; d = addDays(d, 1)) days.push(d);
  return { start, end, days };
}

function firstOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function CalendarChip({ booking }: { booking: Booking }) {
  const counselor = useCounselor(booking);
  const who = booking.name || booking.email || "No name";
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1 rounded px-1 py-0.5 text-[11px] leading-tight",
        CHIP[booking.status],
      )}
      title={[TIME.format(new Date(booking.starts_at)), who, counselor?.name].filter(Boolean).join(" · ")}
    >
      {counselor && <span className={cn("size-1.5 shrink-0 rounded-full", counselor.tone.dot)} />}
      <span className="truncate">
        <span className="font-medium tabular-nums">{shortTime(booking.starts_at)}</span> {who}
      </span>
    </span>
  );
}

/** A session in the calendar's day panel: a card with the time, the booker and the counselor. */
function AgendaItem({ booking, onAdd }: { booking: Booking; onAdd: (b: Booking) => void }) {
  const [open, setOpen] = useState(false);
  const who = booking.name || booking.email || "No name";
  const counselor = useCounselor(booking);
  const joinable = booking.meeting_url && (booking.status === "upcoming" || booking.status === "live");
  const hasMore = booking.questions.length > 0 || !!theirTime(booking) || !!booking.created_at;
  const cancelled = booking.status === "cancelled";

  return (
    <li
      className={cn(
        "bg-card @container rounded-xl border p-3 shadow-xs",
        booking.status === "live" && "border-emerald-500/50 ring-1 ring-emerald-500/20",
        cancelled && "opacity-75",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className={cn("text-sm font-semibold tabular-nums", cancelled && "text-muted-foreground line-through")}>
          {TIME.format(new Date(booking.starts_at))}
          {booking.ends_at && (
            <span className="text-muted-foreground font-normal"> – {TIME.format(new Date(booking.ends_at))}</span>
          )}
        </p>
        {booking.status === "upcoming" ? (
          booking.duration_minutes != null && (
            <span className="text-muted-foreground text-xs">{booking.duration_minutes} min</span>
          )
        ) : (
          <StatusPill status={booking.status} />
        )}
      </div>
      {booking.booking_type && (
        <p className="text-muted-foreground mt-0.5 truncate text-xs">{booking.booking_type.title}</p>
      )}

      <div className="mt-3 flex items-start gap-3">
        <Avatar name={who} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{who}</p>
          {booking.email && (
            <a
              href={`mailto:${booking.email}`}
              className="text-muted-foreground hover:text-foreground flex min-w-0 items-center gap-1 text-xs"
            >
              <Mail className="size-3 shrink-0" />
              <span className="truncate">{booking.email}</span>
            </a>
          )}
          {booking.phone && (
            <a
              href={`tel:${booking.phone}`}
              className="text-muted-foreground hover:text-foreground flex items-center gap-1 text-xs"
            >
              <Phone className="size-3 shrink-0" />
              {formatPhone(booking.phone)}
            </a>
          )}
        </div>
      </div>

      {counselor && <CounselorBlock counselor={counselor} className="bg-secondary/70 mt-3 rounded-lg px-2.5 py-2" />}

      <div className="mt-3 flex items-center gap-2">
        <LeadChip booking={booking} onAdd={onAdd} />
        {joinable && (
          <Button asChild size="sm" variant={booking.status === "live" ? "brand" : "outline"} className="h-7">
            <a href={booking.meeting_url} target="_blank" rel="noreferrer">
              <Video /> Join
            </a>
          </Button>
        )}
        {hasMore && (
          <Button
            size="icon"
            variant="ghost"
            className="ml-auto size-7"
            aria-label={open ? "Hide details" : "Show details"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
          </Button>
        )}
      </div>
      {open && <BookingDetails booking={booking} className="mt-3" />}
    </li>
  );
}

/** The whole page's calendar: a month on the left, the picked day's sessions beside it. */
function BookingCalendar({ host }: { host: HostFilter }) {
  const onAdd = useAddLead();
  const [month, setMonth] = useState(() => firstOfMonth(new Date()));
  const [picked, setPicked] = useState(today);
  const grid = useMemo(() => monthGrid(month), [month]);
  const query = useCalendarBookings(grid.start.toISOString(), grid.end.toISOString(), host);

  const byDay = useMemo(() => {
    const days = new Map<string, Booking[]>();
    for (const b of query.data ?? []) {
      const key = dayKey(b.starts_at);
      days.set(key, [...(days.get(key) ?? []), b]);
    }
    return days;
  }, [query.data]);

  const inMonth = (query.data ?? []).filter(
    (b) => b.status !== "cancelled" && new Date(b.starts_at).getMonth() === month.getMonth(),
  ).length;

  function goTo(next: Date) {
    setMonth(next);
    const now = today();
    setPicked(next.getFullYear() === now.getFullYear() && next.getMonth() === now.getMonth() ? now : next);
  }

  const todayKey = dateKey(today());
  const pickedRows = byDay.get(dateKey(picked)) ?? [];

  return (
    <div className="animate-in fade-in-0 grid grid-cols-1 gap-4 duration-200 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="bg-card min-w-0 overflow-hidden rounded-xl border">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-lg font-semibold">{MONTH.format(month)}</h2>
            {!query.isLoading && (
              <span className="text-muted-foreground text-sm">
                {inMonth} {inMonth === 1 ? "session" : "sessions"}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="sm" className="h-8" onClick={() => goTo(firstOfMonth(new Date()))}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Previous month"
              onClick={() => goTo(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label="Next month"
              onClick={() => goTo(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        <div className="min-w-0">
          {query.isError ? (
            <ErrorState
              className="m-4"
              description={apiErrorMessage(query.error, "Couldn't load the sessions.")}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <div className={cn("transition-opacity", (query.isLoading || query.isPlaceholderData) && "opacity-60")}>
              <div className="grid grid-cols-7 border-b bg-neutral-50 font-general-sans text-[11px] font-medium tracking-wide text-neutral-500 uppercase">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="px-2 py-1.5">
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {grid.days.map((d) => {
                  const key = dateKey(d);
                  const rows = byDay.get(key) ?? [];
                  const thisMonth = d.getMonth() === month.getMonth();
                  const isPicked = key === dateKey(picked);
                  const active = rows.filter((b) => b.status !== "cancelled").length;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPicked(d)}
                      aria-pressed={isPicked}
                      aria-label={`${DAY.format(d)}: ${rows.length} ${rows.length === 1 ? "session" : "sessions"}`}
                      className={cn(
                        "flex min-h-16 min-w-0 flex-col gap-1 border-r border-b p-1 text-left transition-colors outline-none sm:min-h-28 sm:p-1.5 [&:nth-child(7n)]:border-r-0",
                        "hover:bg-muted/50 focus-visible:bg-muted/50",
                        !thisMonth && "bg-neutral-50/70 text-muted-foreground",
                        isPicked && "bg-brand/5 ring-brand ring-2 ring-inset",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-6 place-items-center rounded-full text-xs font-medium tabular-nums",
                          key === todayKey && "bg-brand text-white",
                        )}
                      >
                        {d.getDate()}
                      </span>
                      <span className="hidden min-w-0 flex-col gap-0.5 sm:flex">
                        {rows.slice(0, CHIPS_PER_DAY).map((b) => (
                          <CalendarChip key={b.id} booking={b} />
                        ))}
                        {rows.length > CHIPS_PER_DAY && (
                          <span className="text-muted-foreground px-1 text-[11px]">
                            +{rows.length - CHIPS_PER_DAY} more
                          </span>
                        )}
                      </span>
                      {active > 0 && (
                        <span className="bg-brand mx-auto mt-auto grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold text-white sm:hidden">
                          {active}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="bg-secondary relative min-h-48 overflow-hidden rounded-xl border" aria-label="Sessions on the picked day">
        <div className="flex h-full flex-col xl:absolute xl:inset-0">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3.5">
            <h3 className="truncate font-semibold">{dayLabel(picked.toISOString())}</h3>
            <span className="text-muted-foreground shrink-0 text-sm">
              {pickedRows.length} {pickedRows.length === 1 ? "session" : "sessions"}
            </span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {query.isLoading ? (
              <div className="space-y-3">
                <Skeleton className="bg-card h-40 w-full rounded-xl" />
                <Skeleton className="bg-card h-40 w-full rounded-xl" />
              </div>
            ) : pickedRows.length === 0 ? (
              <div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-sm">
                <CalendarDays className="size-6 opacity-50" />
                No sessions.
              </div>
            ) : (
              <ul className="space-y-3">
                {pickedRows.map((b) => (
                  <AgendaItem key={b.id} booking={b} onAdd={onAdd} />
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------ side cards */

function NextSessionCounselor({ booking }: { booking: Booking }) {
  const counselor = useCounselor(booking);
  return counselor ? <CounselorBlock counselor={counselor} className="bg-secondary/70 rounded-lg px-2.5 py-2" /> : null;
}

function NextSession({ booking, onAdd }: { booking: Booking | null; onAdd: (b: Booking) => void }) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">Next session</CardTitle>
      </CardHeader>
      <CardContent>
        {!booking ? (
          <p className="text-muted-foreground text-sm">No upcoming sessions.</p>
        ) : (
          <div className="space-y-3">
            <div>
              <p className="text-2xl font-semibold tabular-nums">
                {TIME.format(new Date(booking.starts_at))}
              </p>
              <p className="text-muted-foreground text-xs">
                {dayLabel(booking.starts_at)} · {fromNow(booking.starts_at)}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Avatar name={booking.name || booking.email} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{booking.name || booking.email}</p>
                {booking.booking_type && (
                  <p className="text-muted-foreground truncate text-xs">{booking.booking_type.title}</p>
                )}
              </div>
            </div>
            <NextSessionCounselor booking={booking} />
            <div className="flex flex-wrap gap-2">
              {booking.meeting_url && (
                <Button asChild size="sm" variant="brand">
                  <a href={booking.meeting_url} target="_blank" rel="noreferrer">
                    <Video /> Join
                  </a>
                </Button>
              )}
              <LeadChip booking={booking} onAdd={onAdd} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function BookingTypes() {
  const query = useBookingTypes(true);
  const types = query.data ?? [];
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base">Booking links</CardTitle>
      </CardHeader>
      <CardContent className="px-0">
        {query.isLoading ? (
          <div className="space-y-2 px-6">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : query.isError ? (
          <p className="text-destructive px-6 text-sm">{apiErrorMessage(query.error, "Couldn't load the links.")}</p>
        ) : types.length === 0 ? (
          <p className="text-muted-foreground px-6 text-sm">No booking types yet.</p>
        ) : (
          <ul className="divide-y border-y">
            {types.map((t) => (
              <li key={t.id} className={cn("flex items-center gap-3 px-6 py-2.5", t.disabled && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{t.title}</p>
                  <p className="text-muted-foreground text-xs">
                    {[t.duration_minutes ? `${t.duration_minutes} min` : null, price(t), t.disabled ? "Off" : t.private ? "Private" : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                {t.url && (
                  <div className="flex shrink-0 items-center">
                    <Button size="icon" variant="ghost" className="size-8" aria-label={`Copy ${t.title} link`} onClick={() => copy(t.url)}>
                      <Copy />
                    </Button>
                    <Button asChild size="icon" variant="ghost" className="size-8">
                      <a href={t.url} target="_blank" rel="noreferrer" aria-label={`Open ${t.title}`}>
                        <ExternalLink />
                      </a>
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------ the page */

const VIEWS: CounselingView[] = ["upcoming", "past", "cancelled"];
const EVERYONE = "all";

type Mode = "list" | "calendar";
const MODES = [
  { value: "list", label: "List", icon: List },
  { value: "calendar", label: "Calendar", icon: CalendarDays },
] as const;

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (mode: Mode) => void }) {
  return (
    <div role="group" aria-label="View" className="bg-secondary inline-flex h-8 items-center rounded-lg p-[3px]">
      {MODES.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          aria-label={label}
          title={label}
          onClick={() => onChange(value)}
          className={cn(
            "text-foreground/60 hover:text-foreground focus-visible:ring-ring/50 inline-flex h-full cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-sm font-medium whitespace-nowrap transition-all outline-none focus-visible:ring-3",
            mode === value && "bg-utility-static-white text-foreground shadow-sm",
          )}
        >
          <Icon className="size-4" />
          <span className="hidden sm:inline">{label}</span>
        </button>
      ))}
    </div>
  );
}

function CounselorPicker({
  summary,
  host,
  onChange,
}: {
  summary: CounselingSummary;
  host: HostFilter;
  onChange: (host: HostFilter) => void;
}) {
  const counselors = summary.counselors ?? [];
  if (counselors.length === 0 && host === null) return null;
  return (
    <Select value={host === null ? EVERYONE : String(host)} onValueChange={(v) => onChange(v === EVERYONE ? null : Number(v))}>
      <SelectTrigger className="h-8 w-48" aria-label="Counselor">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EVERYONE}>All counselors</SelectItem>
        {counselors.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            <span className={cn("size-2 shrink-0 rounded-full", toneFor(c.id).dot)} />
            {c.name}
          </SelectItem>
        ))}
        {host !== null && !counselors.some((c) => c.id === host) && (
          <SelectItem value={String(host)}>Counselor {host}</SelectItem>
        )}
      </SelectContent>
    </Select>
  );
}

function Freshness({ summary }: { summary: CounselingSummary }) {
  const now = useNow();
  if (!summary.fetched_at) return null;
  const read = `Read from TidyCal ${DATETIME.format(new Date(summary.fetched_at))}`;
  if (summary.live_updates) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs" title={read}>
        <span className="size-1.5 rounded-full bg-emerald-500" />
        Live
      </span>
    );
  }
  return (
    <span className="text-muted-foreground text-xs" title={read}>
      Updated {ago(summary.fetched_at, now)}
    </span>
  );
}

export default function OnlineCounselingPage() {
  const [params, setParams] = useSearchParams();
  const hostParam = params.get("counselor") ?? "";
  const host: HostFilter = /^\d+$/.test(hostParam) ? Number(hostParam) : null;
  const tab = (VIEWS as string[]).includes(params.get("tab") ?? "") ? (params.get("tab") as CounselingView) : "upcoming";
  // ?tab=calendar was the calendar's address before it became its own view.
  const mode: Mode = params.get("view") === "calendar" || params.get("tab") === "calendar" ? "calendar" : "list";
  const summary = useCounselingSummary(host);
  const refresh = useRefreshCounseling(host);
  const { user } = useAuth();
  const [search, setSearch] = useState("");
  const onAdd = useAddLead();
  const data = summary.data;
  const counts = data?.counts;
  const account = data?.account;
  useFollowBookings(data?.fetched_at);

  function setMode(next: Mode) {
    // A history entry, so Back returns to the list.
    setParams((current) => {
      const out = new URLSearchParams(current);
      if (next === "calendar") out.set("view", "calendar");
      else out.delete("view");
      if (out.get("tab") === "calendar") out.delete("tab");
      return out;
    });
  }

  function setParam(name: string, value: string | null) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }

  const busy = refresh.isPending || summary.isFetching;
  const header = (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Online counseling</h1>
      </div>
      {data?.ready && (
        <div className="flex flex-wrap items-center gap-2">
          {account && (
            <span className="text-muted-foreground inline-flex items-center gap-2 text-sm">
              {account.picture ? (
                <img src={account.picture} alt="" className="bg-muted size-6 rounded-full object-cover" />
              ) : (
                <Avatar name={account.name || account.email} className="size-6 text-[10px]" />
              )}
              {account.name || account.email}
            </span>
          )}
          {data.team && <Badge variant="outline">{data.team.name}</Badge>}
          {account?.booking_page && (
            <Button asChild variant="outline" size="sm">
              <a href={account.booking_page} target="_blank" rel="noreferrer">
                <ExternalLink /> Booking page
              </a>
            </Button>
          )}
        </div>
      )}
    </div>
  );

  if (summary.isLoading) {
    return (
      <div className="space-y-6">
        {header}
        <Skeleton className="h-8 w-full max-w-md rounded-lg" />
        <Skeleton className="h-[70px] rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  if (summary.isError && !data) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <CardContent className="space-y-3 py-12 text-center">
            <p className="text-destructive text-sm">{apiErrorMessage(summary.error, "Couldn't reach TidyCal.")}</p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void summary.refetch()}>
                Try again
              </Button>
              {user?.is_staff && (
                <Button asChild variant="ghost" size="sm">
                  <Link to="/settings?section=tidycal">TidyCal settings</Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data?.ready) {
    return (
      <div className="space-y-6">
        {header}
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <span className="bg-brand/10 text-brand grid size-12 place-items-center rounded-full">
              <CalendarClock className="size-6" />
            </span>
            <p className="font-semibold">TidyCal is not connected</p>
            {user?.is_staff ? (
              <Button asChild variant="brand" size="sm">
                <Link to="/settings?section=tidycal">Connect TidyCal</Link>
              </Button>
            ) : (
              <p className="text-muted-foreground text-sm">Ask an admin to connect it.</p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const defaultHost = data.team ? "" : account?.name || "";

  return (
    <DefaultHost.Provider value={defaultHost}>
      <div className="space-y-6">
        {header}

        <div className="flex flex-wrap items-center gap-2">
          <CounselorPicker
            summary={data}
            host={host}
            onChange={(next) => setParam("counselor", next === null ? null : String(next))}
          />
          <div className="ml-auto flex items-center gap-2">
            <Freshness summary={data} />
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              aria-label="Refresh"
              title="Refresh"
              onClick={() => refresh.mutate()}
              disabled={busy}
            >
              <RefreshCw className={cn(busy && "animate-spin")} />
            </Button>
            <ModeSwitch mode={mode} onChange={setMode} />
          </div>
        </div>

        {mode === "calendar" ? (
          <BookingCalendar host={host} />
        ) : (
          <div className="animate-in fade-in-0 space-y-6 duration-200">
            <div className={cn("transition-opacity", summary.isPlaceholderData && "opacity-60")}>
              <Stats counts={counts} />
            </div>

            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
              <div className="bg-card min-w-0 overflow-hidden rounded-xl border">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
                  <Tabs value={tab} onValueChange={(v) => setParam("tab", v === "upcoming" ? null : v)}>
                    <TabsList>
                      <TabsTrigger value="upcoming">
                        Upcoming
                        {!!counts?.live && (
                          <Badge variant="brand" className="ml-1 px-1.5 py-0 text-[10px]">
                            {counts.live} now
                          </Badge>
                        )}
                      </TabsTrigger>
                      <TabsTrigger value="past">Past</TabsTrigger>
                      <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <div className="relative w-full sm:w-64">
                    <Search className="text-muted-foreground absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search name, email, phone"
                      className="pl-8"
                      aria-label="Search sessions"
                    />
                  </div>
                </div>
                <BookingList key={tab} view={tab} search={search} host={host} />
              </div>

              <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
                <NextSession booking={counts?.next ?? null} onAdd={onAdd} />
                <BookingTypes />
              </div>
            </div>
          </div>
        )}
      </div>
    </DefaultHost.Provider>
  );
}
