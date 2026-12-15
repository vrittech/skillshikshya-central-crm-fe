import {
  ExternalLink,
  FileText,
  History,
  Link2,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Trash2,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useTeamsLicences } from "@/hooks/use-teams";
import { openInvoicePdf, useSendInvoices, useStudentInvoices } from "@/hooks/use-invoices";
import { useLeadEnrollments } from "@/hooks/use-leads";
import {
  useDeleteStudent,
  useStudent,
  useStudentDocuments,
} from "@/hooks/use-students";
import { copyText } from "@/lib/clipboard";
import { formatDate, formatDateTime, formatNPR, formatPhone } from "@/lib/leads-format";
import { telHref, whatsappHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { ApiInvoice } from "@/types/invoices";
import type { ApiStudentStatus } from "@/types/leads-api";
import { PaymentDialog } from "../leads/components/enrollment-dialogs";
import { EmailComposer } from "../leads/components/email-composer";
import { TeamsStateBadge } from "../leads/components/teams-licence";
import { StudentCourses } from "./student-courses";
import { StudentFormDialog } from "./student-form-dialog";

const STATUS_TONE: Record<ApiStudentStatus, string> = {
  active: "bg-emerald-500/15 text-emerald-700",
  inactive: "bg-muted text-muted-foreground",
  graduated: "bg-sky-500/15 text-sky-700",
  dropped: "bg-destructive/10 text-destructive",
  transferred: "bg-amber-500/15 text-amber-700",
};

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bg-surface-container-low rounded-xl border p-3">
      <p className="text-xs font-medium text-neutral-500">
        {label}
      </p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** The Teams accounts the student holds now, with their state. */
function TeamsAccounts({ studentId }: { studentId: number }) {
  const { data } = useTeamsLicences({ student: studentId, open: true, page_size: 10 });
  const licences = data?.results ?? [];
  if (licences.length === 0) return null;
  return (
    <div>
      <p className="mb-1 text-sm font-semibold">Teams account</p>
      <ul className="divide-border divide-y rounded-xl border">
        {licences.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <div className="min-w-0">
              <p className="font-mono text-sm">{l.account}</p>
              <p className="text-muted-foreground text-xs">
                {l.course_name}
                {l.batch_name ? ` · ${l.batch_name}` : ""} · Given {formatDate(l.assigned_at)}
                {l.details_sent_at ? ` · Details sent ${formatDate(l.details_sent_at)}` : ""}
              </p>
            </div>
            {l.state && (
              <TeamsStateBadge state={l.state.state} label={l.state.label} reason={l.state.reason} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-sm">{value || "—"}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ tabs */

/** Invoices that can be emailed: not cancelled. */
function sendable(invoices: ApiInvoice[]) {
  return invoices.filter((i) => i.status !== "cancelled");
}

function InvoicesTab({ studentId, email }: { studentId: number; email: string | null }) {
  const { invoices, isLoading } = useStudentInvoices(studentId);
  const { user } = useAuth();
  const send = useSendInvoices();
  const [asking, setAsking] = useState<ApiInvoice[] | null>(null);
  // Sent from here: "Sending…" until the email has gone and the row says so.
  const [sending, setSending] = useState<Map<number, string | null>>(() => new Map());

  if (isLoading) return <Skeleton className="h-24 w-full rounded-xl" />;
  if (!invoices.length)
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        No invoices.
      </p>
    );

  const canSend = Boolean(user?.is_staff);
  const notSent = sendable(invoices).filter((i) => !i.sent_at && !sending.has(i.id));
  const to = asking ? [...new Set(asking.map((i) => i.emailed_to || email).filter(Boolean))] : [];

  function confirm() {
    if (!asking) return;
    const ids = asking.map((i) => i.id);
    send.mutate(ids, {
      onSuccess: () =>
        setSending((now) => {
          const next = new Map(now);
          for (const i of asking) next.set(i.id, i.sent_at);
          return next;
        }),
      onSettled: () => setAsking(null),
    });
  }

  return (
    <div className="space-y-3">
      {canSend && notSent.length > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
          <p className="text-sm font-medium">
            {notSent.length} not emailed
          </p>
          <Button size="sm" variant="brand" onClick={() => setAsking(notSent)}>
            <Send /> {notSent.length === 1 ? "Send" : "Send all"}
          </Button>
        </div>
      )}

      <ul className="divide-border divide-y">
        {invoices.map((i) => {
          const waiting = sending.has(i.id) && sending.get(i.id) === i.sent_at;
          return (
            <li key={i.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold">
                  {i.invoice_number}
                  {i.status === "cancelled" && (
                    <span className="text-destructive ml-2 font-sans">Cancelled</span>
                  )}
                </p>
                {i.status === "cancelled" && i.cancel_reason && (
                  <p className="text-muted-foreground truncate text-xs">Reason: {i.cancel_reason}</p>
                )}
                <p className="text-muted-foreground truncate text-xs">
                  {i.type_display ?? i.type} · {i.course_name || "—"} · {formatDate(i.created_at)}
                </p>
                <p className={cn("text-xs", !i.sent_at && !waiting && i.status !== "cancelled" ? "text-amber-700" : "text-muted-foreground")}>
                  {waiting
                    ? "Sending…"
                    : i.sent_at
                      ? `Emailed to ${i.emailed_to} · ${formatDateTime(i.sent_at)}`
                      : "Not emailed yet"}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className={
                    i.status === "cancelled"
                      ? "text-muted-foreground text-sm font-medium tabular-nums line-through"
                      : "text-sm font-medium tabular-nums"
                  }
                >
                  {formatNPR(Number(i.amount))}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground size-8"
                  title="Open PDF"
                  aria-label="Open PDF"
                  onClick={() => openInvoicePdf(i.id)}
                >
                  <FileText />
                </Button>
                {canSend && i.status !== "cancelled" && (
                  <Button size="sm" variant="outline" disabled={waiting} onClick={() => setAsking([i])}>
                    <Send /> {i.sent_at ? "Send again" : "Send"}
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <AlertDialog open={asking != null} onOpenChange={(o) => !o && !send.isPending && setAsking(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {asking?.length === 1 ? `Email ${asking[0].invoice_number}?` : `Email ${asking?.length ?? 0} invoices?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {to.length ? `To ${to.join(", ")}` : "To the lead's email"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {asking && asking.length > 1 && (
            <ul className="text-muted-foreground max-h-40 space-y-1 overflow-y-auto text-sm">
              {asking.map((i) => (
                <li key={i.id} className="flex justify-between gap-3">
                  <span className="font-mono text-xs">{i.invoice_number}</span>
                  <span className="tabular-nums">{formatNPR(Number(i.amount))}</span>
                </li>
              ))}
            </ul>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={send.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: "brand" })}
              disabled={send.isPending}
              onClick={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              {send.isPending ? "Sending…" : "Send"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function DocumentsTab({ studentId }: { studentId: number }) {
  const { data, isLoading } = useStudentDocuments(studentId);
  const docs = data?.results ?? [];

  if (isLoading) return <Skeleton className="h-20 w-full rounded-xl" />;
  if (!docs.length)
    return <p className="text-muted-foreground py-8 text-center text-sm">No documents uploaded.</p>;

  return (
    <ul className="divide-border divide-y">
      {docs.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="text-muted-foreground size-4 shrink-0" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{d.document_type}</p>
              {d.created_at && (
                <p className="text-muted-foreground text-xs">{formatDate(d.created_at)}</p>
              )}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => window.open(d.file, "_blank")}>
            <ExternalLink /> Open
          </Button>
        </li>
      ))}
    </ul>
  );
}

/** Copies the student's fee page link (invoices, receipts, what is due). With more than one course, pick which. */
function CopyFeeLinkButton({ leadId, studentId }: { leadId: number; studentId: number }) {
  const { enrollments } = useLeadEnrollments(leadId);
  const links = enrollments.filter((e) => e.fee_link && (e.student == null || e.student === studentId));
  if (!links.length) return null;

  function copy(link: string) {
    void copyText(link).then(
      () => toast.success("Fee link copied"),
      () => toast.error("Could not copy the link"),
    );
  }

  if (links.length === 1) {
    return (
      <Button size="sm" variant="outline" className="w-fit" onClick={() => copy(links[0].fee_link as string)}>
        <Link2 /> Copy fee link
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="w-fit">
          <Link2 /> Copy fee link
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {links.map((e) => (
          <DropdownMenuItem key={e.id} onSelect={() => copy(e.fee_link as string)}>
            {[e.course_name, e.batch_name].filter(Boolean).join(" · ")}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Opens the Invoices tab; shows how many were never emailed. */
function EmailInvoiceButton({ studentId, onOpen }: { studentId: number; onOpen: () => void }) {
  const { invoices } = useStudentInvoices(studentId);
  const open = sendable(invoices);
  if (open.length === 0) return null;
  const notSent = open.filter((i) => !i.sent_at).length;
  return (
    <Button size="sm" variant="outline" className="w-fit" onClick={onOpen}>
      <Send /> Email invoice
      {notSent > 0 && (
        <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800 tabular-nums">
          {notSent}
        </span>
      )}
    </Button>
  );
}

/* ------------------------------------------------------------------ sheet */

/** Student detail — profile, payment summary, invoices, documents. */
export function StudentDetailSheet({
  studentId,
  onClose,
}: {
  studentId: number | null;
  onClose: () => void;
}) {
  const { data: student, isLoading } = useStudent(studentId);
  const { hasPerm, user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const removeStudent = useDeleteStudent();
  const { can } = useRole();
  // The tab, per student: another student opens on Overview.
  const [picked, setPicked] = useState<{ id: number | null; tab: string }>({ id: null, tab: "overview" });
  const tab = picked.id === studentId ? picked.tab : "overview";
  const openTab = (next: string) => setPicked({ id: studentId, tab: next });
  const sees = {
    invoices: hasPerm("invoices.view_invoice"),
    documents: hasPerm("student.view_studentdocument"),
    teams: hasPerm("lead.view_teamslicence"),
    payments: hasPerm("lead.view_payment"),
  };

  return (
    <Sheet open={studentId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-2xl">
        <SheetHeader>
          {isLoading || !student ? (
            <Skeleton className="h-10 w-56" />
          ) : (
            <>
              <SheetTitle className="flex items-center gap-2">
                {student.full_name}
                <Badge variant="secondary" className={cn("capitalize", STATUS_TONE[student.status])}>
                  {student.status}
                </Badge>
              </SheetTitle>
              <SheetDescription>
                <span className="font-mono">{student.student_id}</span> · {student.phone ? formatPhone(student.phone) : ""}
              </SheetDescription>
              {(student.phone || (student.lead != null && can("email.send"))) && (
                <div className="flex gap-2 [&>*]:flex-1">
                  {student.phone && (
                    <>
                      <Button variant="outline" asChild>
                        <a href={telHref(student.phone)}>
                          <Phone /> Call
                        </a>
                      </Button>
                      <Button variant="outline" asChild>
                        <a href={whatsappHref(student.phone)} target="_blank" rel="noopener noreferrer">
                          <MessageCircle /> WhatsApp
                        </a>
                      </Button>
                    </>
                  )}
                  {student.lead != null && can("email.send") && (
                    <Button aria-keyshortcuts="M" variant="outline" onClick={() => setEmailing(true)}>
                      <Mail /> Email
                    </Button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {student.lead != null && can("payment.record") && (
                  <Button aria-keyshortcuts="P" size="sm" variant="brand" className="w-fit" onClick={() => setPaying(true)}>
                    <Wallet /> Record payment
                  </Button>
                )}
                {sees.invoices && user?.is_staff && (
                  <EmailInvoiceButton studentId={student.id} onOpen={() => openTab("invoices")} />
                )}
                {student.lead != null && can("enrollment.manage") && (
                  <CopyFeeLinkButton leadId={student.lead} studentId={student.id} />
                )}
                {hasPerm("student.change_student") && (
                  <Button aria-keyshortcuts="E" size="sm" variant="outline" className="w-fit" onClick={() => setEditing(true)}>
                    <Pencil /> Edit
                  </Button>
                )}
                {student.lead != null && can("leads.view") && (
                  <Button size="sm" variant="outline" className="w-fit" asChild>
                    <Link to={`/leads/${student.lead}?tab=activity`}>
                      <History /> Activity
                    </Link>
                  </Button>
                )}
                {/* Only a student added by hand (no lead) can go; the server checks nothing hangs on it. */}
                {student.lead == null && hasPerm("student.delete_student") && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive w-fit"
                    onClick={() => setDeleting(true)}
                  >
                    <Trash2 /> Delete
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetHeader>

        <SheetBody>
          {isLoading || !student ? (
            <div className="space-y-3">
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-40 w-full rounded-xl" />
            </div>
          ) : (
            <Tabs value={tab} onValueChange={openTab} className="space-y-4">
              <TabsList className="w-full">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                {sees.invoices && <TabsTrigger value="invoices">Invoices</TabsTrigger>}
                {sees.documents && <TabsTrigger value="documents">Documents</TabsTrigger>}
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                <div className={cn("grid gap-2", student.total_paid != null ? "grid-cols-3" : "grid-cols-2")}>
                  {student.total_paid != null && (
                    <Stat label="Total paid" value={formatNPR(Number(student.total_paid))} />
                  )}
                  <Stat label="Enrollments" value={student.enrollment_count ?? 0} />
                  <Stat label="Documents" value={student.document_count ?? 0} />
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-xl border p-3">
                  <Field label="Email" value={student.email} />
                  <Field label="Secondary phone" value={student.secondary_phone} />
                  <Field label="Date of birth" value={student.date_of_birth ? formatDate(student.date_of_birth) : null} />
                  <Field label="Gender" value={student.gender} />
                  <Field label="Address" value={[student.address, student.city, student.state].filter(Boolean).join(", ")} />
                  <Field label="Enrolled" value={student.enrolled_at ? formatDate(student.enrolled_at) : null} />
                  <Field
                    label="Guardian"
                    value={
                      student.guardian_name
                        ? `${student.guardian_name}${student.guardian_relation ? ` (${student.guardian_relation})` : ""}${student.guardian_phone ? ` · ${formatPhone(student.guardian_phone)}` : ""}`
                        : null
                    }
                  />
                  <Field
                    label="Emergency contact"
                    value={
                      student.emergency_contact_name
                        ? `${student.emergency_contact_name}${student.emergency_contact_phone ? ` · ${student.emergency_contact_phone}` : ""}`
                        : null
                    }
                  />
                  <Field label="Source" value={student.source_name} />
                  <Field label="Counselor" value={student.assigned_counselor_name} />
                </div>

                {student.notes && (
                  <p className="text-muted-foreground rounded-xl border p-3 text-sm">{student.notes}</p>
                )}

                {hasPerm("lead.view_enrollment") && <StudentCourses student={student} />}

                {sees.teams && <TeamsAccounts studentId={student.id} />}

                {sees.payments && (
                <div>
                  <p className="mb-1 text-sm font-semibold">Recent payments</p>
                  {student.recent_payments?.length ? (
                    <ul className="divide-border divide-y">
                      {student.recent_payments.map((p, i) => (
                        <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{formatNPR(Number(p.amount))}</p>
                            <p className="text-muted-foreground truncate text-xs">
                              {formatDateTime(p.payment_date)} · {p.account_name || (p.payment_method ?? "").replace(/_/g, " ")}
                              {p.course ? ` · ${p.course}` : ""}
                              {p.transaction_reference ? ` · ${p.transaction_reference}` : ""}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize",
                              p.status === "successful"
                                ? "bg-emerald-500/15 text-emerald-700"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {p.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground py-4 text-sm">No payments recorded yet.</p>
                  )}
                </div>
                )}
              </TabsContent>

              {sees.invoices && (
                <TabsContent value="invoices">
                  <InvoicesTab studentId={student.id} email={student.email} />
                </TabsContent>
              )}

              {sees.documents && (
                <TabsContent value="documents">
                  <DocumentsTab studentId={student.id} />
                </TabsContent>
              )}
            </Tabs>
          )}
        </SheetBody>
      </SheetContent>
      <StudentFormDialog open={editing && student != null} student={student} onClose={() => setEditing(false)} />
      <AlertDialog open={deleting && student != null} onOpenChange={(o) => !o && setDeleting(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {student?.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {student?.student_id} will be removed. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() =>
                student &&
                removeStudent.mutate(student.id, {
                  onSuccess: () => {
                    setDeleting(false);
                    onClose();
                  },
                })
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <PaymentDialog
        open={paying && student?.lead != null}
        onClose={() => setPaying(false)}
        leadId={student?.lead ?? undefined}
        leadName={student?.full_name}
        converted
      />
      <EmailComposer
        open={emailing && student?.lead != null}
        onClose={() => setEmailing(false)}
        leads={student?.lead != null ? [{ id: student.lead, name: student.full_name, email: student.email }] : []}
      />
    </Sheet>
  );
}
