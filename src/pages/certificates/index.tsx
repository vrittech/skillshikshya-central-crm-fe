import {
  Award,
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  MoreHorizontal,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { DeleteCertificateDialog, EarlyBadge } from "@/components/certificate-actions";
import { ReasonDialog } from "@/components/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import {
  useCancelCertificate,
  useCertificates,
  useOpenCertificate,
  usePrintCertificate,
  useSendCertificate,
} from "@/hooks/use-certificates";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { Certificate, CertificateListParams } from "@/types/certificates";
import { GiveCertificatesDialog } from "./give-certificates-dialog";

const PAGE_SIZE = 25;

type StatusFilter = "all" | "valid" | "cancelled" | "early";

/** Every completion certificate in the workspace: give, open, send again, cancel. */
export default function CertificatesPage() {
  const { can } = useRole();
  const canManage = can("enrollment.manage");

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<StatusFilter>("all");
  // ?search= opens on one certificate (the Google Chat cards link here).
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get("search") ?? "");
  const [giving, setGiving] = useState(false);
  const [cancelling, setCancelling] = useState<Certificate | null>(null);
  const [deleting, setDeleting] = useState<Certificate | null>(null);
  const { hasPerm } = useAuth();
  const canDelete = hasPerm("course.delete_certificate");
  const q = useDebouncedValue(search.trim());

  useEffect(() => setPage(1), [status, q]);

  const params = useMemo<CertificateListParams>(
    () => ({
      page,
      page_size: PAGE_SIZE,
      status: status === "all" || status === "early" ? undefined : status,
      early: status === "early" || undefined,
      search: q || undefined,
    }),
    [page, status, q],
  );
  const { data, isLoading } = useCertificates(params);
  const rows = data?.results ?? [];
  const count = data?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const open = useOpenCertificate();
  const print = usePrintCertificate();
  const send = useSendCertificate();
  const cancel = useCancelCertificate();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Certificates</h1>
        {canManage && (
          <Button onClick={() => setGiving(true)}>
            <Plus /> Give certificate
          </Button>
        )}
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[15rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search number, student, course or batch"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
            <SelectTrigger className="h-9 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="valid">Valid</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
              <SelectItem value="early">Issued early</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Certificate</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Batch</TableHead>
                <TableHead>Given</TableHead>
                <TableHead className="w-12" />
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
                  <TableCell colSpan={6} className="py-14 text-center">
                    <Award className="text-muted-foreground mx-auto size-8 opacity-40" />
                    <p className="mt-2 text-sm font-semibold">No certificates</p>
                  </TableCell>
                </TableRow>
              )}
              {rows.map((c) => {
                const cancelled = c.cancelled_at != null;
                return (
                  <TableRow key={c.id} className={cn(cancelled && "opacity-70")}>
                    <TableCell>
                      <p className="font-mono text-xs font-semibold">{c.number}</p>
                      <EarlyBadge certificate={c} className="mt-1 block" />
                      {!cancelled && c.email_sent_at == null && (
                        <Badge variant="warning" className="mt-1">
                          Not sent
                        </Badge>
                      )}
                      {cancelled && (
                        <div className="mt-1 max-w-56">
                          <Badge variant="secondary" className="bg-destructive/10 text-destructive">
                            Cancelled
                          </Badge>
                          <p className="text-muted-foreground mt-1 truncate text-xs" title={c.cancel_reason}>
                            {c.cancel_reason}
                            {c.cancelled_by_name && ` · ${c.cancelled_by_name}`}
                          </p>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link to={`/enrollments/${c.enrollment}`} className="font-medium hover:underline">
                        {c.student_name}
                      </Link>
                      {c.student_id && <p className="text-muted-foreground font-mono text-xs">{c.student_id}</p>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{c.course_name}</TableCell>
                    <TableCell>
                      <Link to={`/batches/${c.course_batch}`} className="hover:underline">
                        {c.batch_name}
                      </Link>
                      {c.shift_name && <p className="text-muted-foreground text-xs">{c.shift_name}</p>}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(c.completed_on)}
                      {c.issued_by_name && <p className="text-muted-foreground text-xs">{c.issued_by_name}</p>}
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Certificate actions">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onSelect={() => open.mutate(c.id)}>
                            <Download className="size-4" /> Open PDF
                          </DropdownMenuItem>
                          <DropdownMenuItem onSelect={() => print.mutate(c.id)}>
                            <Printer className="size-4" /> Print
                          </DropdownMenuItem>
                          {canManage && !cancelled && (
                            <DropdownMenuItem disabled={send.isPending} onSelect={() => send.mutate(c.id)}>
                              <Send className="size-4" /> {c.email_sent_at ? "Send again" : "Send"}
                            </DropdownMenuItem>
                          )}
                          {canManage && !cancelled && (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onSelect={() => setCancelling(c)}
                            >
                              <Ban className="size-4" /> Cancel certificate
                            </DropdownMenuItem>
                          )}
                          {canDelete && (
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(c)}>
                              <Trash2 className="size-4" /> Delete certificate
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>

        {count > PAGE_SIZE && (
          <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
            <span className="text-muted-foreground text-sm">
              Page {page} of {totalPages} · {count} certificates
            </span>
            <div className="flex items-center gap-2">
              <Button
                aria-keyshortcuts="["
                aria-label="Previous page"
                variant="ghost"
                size="icon"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                aria-keyshortcuts="]"
                aria-label="Next page"
                variant="ghost"
                size="icon"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        )}
      </div>

      {canManage && <GiveCertificatesDialog open={giving} onOpenChange={setGiving} />}
      {canDelete && <DeleteCertificateDialog certificate={deleting} onClose={() => setDeleting(null)} />}

      <ReasonDialog
        open={cancelling != null}
        onClose={() => setCancelling(null)}
        title="Cancel certificate"
        description={cancelling ? `${cancelling.number} · ${cancelling.student_name}` : undefined}
        confirmLabel="Cancel certificate"
        destructive
        pending={cancel.isPending}
        onConfirm={(reason) => {
          if (!cancelling) return;
          cancel.mutate({ id: cancelling.id, reason }, { onSuccess: () => setCancelling(null) });
        }}
      />
    </div>
  );
}
