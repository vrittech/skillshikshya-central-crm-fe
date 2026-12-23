import { Download, Eye, GraduationCap, MoreHorizontal, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useStudents } from "@/hooks/use-students";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatPhone, initialsOf } from "@/lib/leads-format";
import { studentsService } from "@/services/students.service";
import type { ApiStudent, ApiStudentStatus } from "@/types/leads-api";
import { PaymentDialog } from "../leads/components/enrollment-dialogs";
import { DeleteStudentDialog } from "./delete-student-dialog";
import { StudentDetailSheet } from "./student-detail-sheet";
import { EditStudentDialog, StudentFormDialog } from "./student-form-dialog";

const STATUS_TONE: Record<ApiStudentStatus, string> = {
  active: "bg-emerald-500/10 text-emerald-700",
  inactive: "bg-muted text-muted-foreground",
  graduated: "bg-sky-500/10 text-sky-700",
  dropped: "bg-destructive/10 text-destructive",
  transferred: "bg-amber-500/10 text-amber-700",
};

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "graduated", label: "Graduated" },
  { value: "dropped", label: "Dropped" },
  { value: "transferred", label: "Transferred" },
];

export default function StudentsPage() {
  const { hasPerm } = useAuth();
  const canEdit = hasPerm("student.change_student");
  const canPay = useRole().can("payment.record");
  const canDelete = hasPerm("student.delete_student");
  const [deleting, setDeleting] = useState<ApiStudent | null>(null);
  const [paying, setPaying] = useState<{ lead: number; name: string } | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const params = useMemo(
    () => ({
      page,
      page_size: pageSize,
      search: debounced || undefined,
      status: status === "all" ? undefined : status,
    }),
    [page, pageSize, debounced, status],
  );

  const { data, isLoading } = useStudents(params);
  const rows = data?.results ?? [];

  async function handleExport() {
    setExporting(true);
    try {
      // Export honours the active filters (same query params as the list).
      await studentsService.exportCsv({
        search: params.search,
        status: params.status,
        ordering: "-created_at",
      });
    } catch (err) {
      toast.error(apiErrorMessage(err, "Export failed"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Students</h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            Enrolled students.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button loading={exporting} variant="outline" onClick={handleExport} disabled={exporting}>
            <Download /> Export CSV
          </Button>
          {hasPerm("student.add_student") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setFormOpen(true)}>
              <Plus /> New student
            </Button>
          )}
        </div>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[16rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search students, ID, phone..."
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
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-9 min-w-[10rem]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTERS.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Student ID</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Enrolled</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-20 pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-12 text-center">
                  <GraduationCap className="text-muted-foreground mx-auto size-6" />
                  <p className="mt-2 text-sm font-semibold">No students yet</p>
                </TableCell>
              </TableRow>
            )}
            {rows.map((s) => (
              <TableRow key={s.id} className="cursor-pointer" onClick={() => setDetailId(s.id)}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="bg-brand-fixed-dim/30 text-brand-container flex size-9 items-center justify-center rounded-full text-xs font-bold">
                      {initialsOf(s.full_name)}
                    </span>
                    <div>
                      <p className="font-semibold">{s.full_name}</p>
                      {s.email && <p className="text-muted-foreground text-xs">{s.email}</p>}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-sm">{s.student_id}</TableCell>
                <TableCell className="text-muted-foreground text-sm">{s.phone ? formatPhone(s.phone) : ""}</TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {s.enrolled_at ? formatDate(s.enrolled_at) : "—"}
                </TableCell>
                <TableCell>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${STATUS_TONE[s.status]}`}>
                    {s.status}
                  </span>
                </TableCell>
                <TableCell className="pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button size="icon" variant="ghost" className="size-8" aria-label={`Actions for ${s.full_name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem onSelect={() => setDetailId(s.id)}>
                        <Eye className="size-4" /> View
                      </DropdownMenuItem>
                      {canEdit && (
                        <DropdownMenuItem onSelect={() => setEditId(s.id)}>
                          <Pencil className="size-4" /> Edit
                        </DropdownMenuItem>
                      )}
                      {canPay && s.lead != null && (
                        <DropdownMenuItem onSelect={() => setPaying({ lead: s.lead!, name: s.full_name })}>
                          <Wallet className="size-4" /> Record payment
                        </DropdownMenuItem>
                      )}
                      {canDelete && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(s)}>
                            <Trash2 className="size-4" /> Delete
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <ListPager
          page={page}
          pageSize={pageSize}
          count={data?.count ?? 0}
          noun="students"
          onPage={setPage}
          onPageSize={(n) => {
            setPageSize(n);
            setPage(1);
          }}
        />
      </div>

      <StudentFormDialog open={formOpen} onClose={() => setFormOpen(false)} />
      <EditStudentDialog studentId={editId} onClose={() => setEditId(null)} />
      <PaymentDialog
        open={paying != null}
        onClose={() => setPaying(null)}
        leadId={paying?.lead}
        leadName={paying?.name}
        converted
      />

      <StudentDetailSheet studentId={detailId} onClose={() => setDetailId(null)} />
      <DeleteStudentDialog student={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
