import { GraduationCap, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useEnrollments } from "@/hooks/use-billing";
import { useAgentOptions } from "@/hooks/use-users";
import { formatDate, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { EnrollDialog } from "@/pages/leads/components/enroll-dialog";
import type { ApiEnrollmentStatus, ApiSeatState } from "@/types/leads-api";

const STATUS_TONE: Record<string, string> = {
  active: "bg-brand-fixed-dim/20 text-brand-container",
  confirmed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  completed: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  pending: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  cancelled: "bg-destructive/10 text-destructive",
  dropped_out: "bg-destructive/10 text-destructive",
  transferred: "bg-muted text-muted-foreground",
};

const STATUSES: ApiEnrollmentStatus[] = [
  "pending",
  "confirmed",
  "active",
  "completed",
  "cancelled",
  "dropped_out",
  "transferred",
];

export default function EnrollmentsPage() {
  const navigate = useNavigate();
  const { can } = useRole();
  const [params, setParams] = useSearchParams();
  // ?agent=12 (or none) from the Agents page.
  const agentParam = params.get("agent") ?? "all";
  const agent = agentParam === "none" ? "none" : /^\d+$/.test(agentParam) ? Number(agentParam) : undefined;
  const agents = useAgentOptions();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ApiEnrollmentStatus | "all">("all");
  const [seat, setSeat] = useState<ApiSeatState | "all">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [createOpen, setCreateOpen] = useState(false);
  const { rows, count, isLoading } = useEnrollments({
    page,
    pageSize,
    search,
    status: status === "all" ? undefined : status,
    seat: seat === "all" ? undefined : seat,
    agent,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Enrollments</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Enrollments across all leads.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative max-w-sm min-w-[14rem] flex-1">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder="Search by lead, course, or batch"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v as ApiEnrollmentStatus | "all");
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s.replace(/_/g, " ")}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
            value={seat}
            onValueChange={(v) => {
              setSeat(v as ApiSeatState | "all");
              setPage(1);
            }}
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All seats" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All seats</SelectItem>
              <SelectItem value="seated">In a batch</SelectItem>
              <SelectItem value="paused">Paused</SelectItem>
              <SelectItem value="none">No batch</SelectItem>
            </SelectContent>
          </Select>
        <Select
          value={agent === undefined ? "all" : String(agent)}
          onValueChange={(v) => {
            const next = new URLSearchParams(params);
            if (v === "all") next.delete("agent");
            else next.set("agent", v);
            setParams(next, { replace: true });
            setPage(1);
          }}
        >
          <SelectTrigger className="w-44">
            <SelectValue placeholder="All counselors" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All counselors</SelectItem>
            <SelectItem value="none">No counselor</SelectItem>
            {(agents.data?.results ?? []).map((u) => (
              <SelectItem key={u.id} value={String(u.id)}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {can("enrollment.create") && (
          <Button variant="brand" onClick={() => setCreateOpen(true)}>
            <Plus /> New enrollment
          </Button>
        )}
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lead</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Counselor</TableHead>
                <TableHead>Enrolled</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="text-right">Remaining</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={9}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="py-14 text-center">
                    <GraduationCap className="text-muted-foreground mx-auto size-8 opacity-40" />
                    <p className="text-muted-foreground mt-2 text-sm">No enrollments found.</p>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((e) => (
                <TableRow
                  key={e.id}
                  className={cn("cursor-pointer")}
                  onClick={() => navigate(`/enrollments/${e.id}`)}
                >
                  <TableCell className="font-semibold">
                    {e.leadId ? (
                      <Link
                        to={`/leads/${e.leadId}`}
                        className="hover:underline"
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        {e.leadName}
                      </Link>
                    ) : (
                      e.leadName
                    )}
                  </TableCell>
                  <TableCell>{e.courseName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {e.batch || "—"}
                    {e.seatState === "paused" && (
                      <div className="mt-1 flex items-center gap-1.5">
                        <Badge variant="outline">Paused</Badge>
                        {e.pausedOn && <span className="text-xs">{formatDate(e.pausedOn)}</span>}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={cn("capitalize", STATUS_TONE[e.status] ?? "bg-muted text-muted-foreground")}
                    >
                      {e.status.replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className={cn(!e.agentName && "text-muted-foreground")}>
                    {e.agentName ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {e.enrollmentDate ? formatDate(e.enrollmentDate) : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatNPR(e.agreed)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNPR(e.paid)}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums font-medium",
                      e.remaining > 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400",
                    )}
                  >
                    {e.isFullPaid ? "Paid" : formatNPR(e.remaining)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <ListPager
          page={page}
          pageSize={pageSize}
          count={count}
          noun="enrollments"
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      <EnrollDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        allowLeadPick
      />
    </div>
  );
}
