import {
  ArrowRightLeft,
  ArrowLeft,
  Building2,
  CalendarPlus,
  Copy,
  GraduationCap,
  Mail,
  MessageCircle,
  MoreHorizontal,
  PencilLine,
  Phone,
  PhoneCall,
  Skull,
  Undo2,
  UserPlus,
  UserRound,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CopyText } from "@/components/copy-text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRole } from "@/context/role";
import {
  EDUCATION_LEVELS,
  labelOf,
  LEARNING_MODES,
  SHIFTS,
} from "@/data/lead-lookups";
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
import { Skeleton } from "@/components/ui/skeleton";
import { LeadPresence } from "@/components/live/presence";
import { useShowLead } from "@/lib/live/presence";
import { useBringBack, useDeleteLead, useLead } from "@/hooks/use-leads";
import { useLeadMessageActions } from "@/hooks/use-lead-message-actions";
import { EnquiriesPanel } from "@/pages/leads/components/enquiries-panel";
import { EnrollmentsPanel, LeadPaymentsPanel } from "@/pages/leads/components/enrollments-panel";
import {
  formatDate,
  formatDateTime,
  formatDue,
  formatDuration,
  formatPhone,
  initialsOf,
  isOverdue,
  relativeToToday,
  splitFollowUp,
} from "@/lib/leads-format";
import { CompleteFollowUpDialog } from "@/pages/follow-ups/complete-follow-up-dialog";
import { FollowUpOwnerButton } from "@/pages/follow-ups/follow-up-owner-button";
import { LeadFollowUps } from "@/pages/follow-ups/lead-follow-ups";
import { telHref, whatsappHref } from "@/lib/phone";
import { PARKED_LABEL } from "@/lib/lead-parked";
import { cn } from "@/lib/utils";
import type { Activity, LeadCustomData } from "@/types/leads";
import { LeadTimeline } from "./components/lead-timeline";
import { LeadTasks } from "@/components/tasks/lead-tasks";
import { CounsellingSessionsPanel } from "@/pages/physical-counselling/sessions-panel";
import { SheetRows } from "./components/sheet-rows";
import { CallRecordingPlayer } from "./components/voice-notes";
import { EditCallDialog } from "./components/edit-call-dialog";
import { LeadActionDialogs, type LeadAction } from "./components/lead-action-dialogs";
import { OutcomeBadge, PriorityBadge, ScoreBar, StatusBadge, TagBadges } from "./components/lead-badges";
import { JrpBatchControl } from "./components/jrp-batch-control";
import { LeadNotes } from "./components/lead-notes";
import { SendSyllabusButton } from "./components/send-syllabus-button";

/* --------------------------------------------- dynamic (JSONB) field render */

function dynamicRows(data: LeadCustomData): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const push = (label: string, value: string | undefined | null) => {
    if (value != null && value !== "") rows.push({ label, value });
  };
  push("Preferred learning mode", data.preferredLearningMode && labelOf(LEARNING_MODES, data.preferredLearningMode));
  push("Preferred shift", data.preferredShift && labelOf(SHIFTS, data.preferredShift));
  push("Preferred timing", data.preferredTiming);
  push("Preferred duration", data.preferredCourseDuration?.replace(/_/g, " "));
  if (data.hasLaptop != null) push("Laptop available", data.hasLaptop ? "Yes" : "No");
  push("Institution", data.institutionName);
  push("Education level", data.educationLevel && labelOf(EDUCATION_LEVELS, data.educationLevel));
  if (data.emergencyContact)
    push(
      "Emergency contact",
      `${data.emergencyContact.name} (${data.emergencyContact.relationship}) · ${formatPhone(data.emergencyContact.phone)}`,
    );
  if (data.referral) push("Referral code", data.referral.code);
  if (data.referral?.referredByName) push("Referred by", data.referral.referredByName);
  push("Master class topic", data.masterClassTopic);
  if (data.masterClassPreferredDate) push("Preferred date", formatDate(data.masterClassPreferredDate));
  push("Preferred mode", data.masterClassPreferredMode && labelOf(LEARNING_MODES, data.masterClassPreferredMode));
  push("Subject", data.inquirySubject);
  push("Category", data.inquiryCategory);
  push("Message", data.inquiryMessage);
  if (data.externalSource)
    push("Ad source", `${data.externalSource.platform}${data.externalSource.adName ? ` · ${data.externalSource.adName}` : ""}`);
  return rows;
}

/* ------------------------------------------------------- small UI helpers */

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

/** A titled section inside the unified record card (no nested card frame). */
function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Small tinted label/value box for the info grid. */
function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="bg-surface-container-low rounded-lg border p-3">
      <p className="text-xs font-medium text-neutral-500">
        {label}
      </p>
      <p className="mt-1 text-sm font-medium break-words">{value}</p>
    </div>
  );
}

function copy(text: string, label: string) {
  void navigator.clipboard?.writeText(text);
  toast.success(`${label} copied`);
}

function CallHistory({
  leadId,
  calls,
  onEdit,
}: {
  leadId: number;
  calls: Activity[];
  onEdit?: (c: Activity) => void;
}) {
  if (calls.length === 0) {
    return <p className="text-muted-foreground py-6 text-center text-sm">No calls logged yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[54rem] text-sm">
        <thead>
          <tr className="font-general-sans border-b text-left text-xs font-medium tracking-wide text-neutral-400 uppercase">
            <th className="py-2 pr-3 font-semibold">Timestamp</th>
            <th className="py-2 pr-3 font-semibold">Direction</th>
            <th className="py-2 pr-3 font-semibold">Caller</th>
            <th className="py-2 pr-3 font-semibold">Duration</th>
            <th className="py-2 pr-3 font-semibold">Recording</th>
            <th className="py-2 pr-3 font-semibold">Outcome</th>
            <th className="py-2 pr-3 font-semibold">Notes</th>
            <th className="py-2 pr-3 font-semibold">Next action</th>
            {onEdit && <th className="w-10" />}
          </tr>
        </thead>
        <tbody>
          {calls.map((c) => (
            <tr key={c.id} className="border-b last:border-0">
              <td className="py-2.5 pr-3 whitespace-nowrap">{formatDateTime(c.at)}</td>
              <td className="py-2.5 pr-3 capitalize">{c.direction ?? "—"}</td>
              <td className="py-2.5 pr-3 whitespace-nowrap">{c.performedBy}</td>
              <td className="py-2.5 pr-3 whitespace-nowrap">{formatDuration(c.durationSeconds)}</td>
              <td className="py-2.5 pr-3">
                {c.recording && c.apiCallId != null ? (
                  <CallRecordingPlayer leadId={leadId} callId={c.apiCallId} seconds={c.recording.durationSeconds} />
                ) : c.recordingUrl ? (
                  <a href={c.recordingUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                    Link
                  </a>
                ) : (
                  "—"
                )}
              </td>
              <td className="py-2.5 pr-3">
                {c.outcome ? <OutcomeBadge outcome={c.outcome} /> : "—"}
              </td>
              <td className="text-muted-foreground max-w-[18rem] py-2.5 pr-3">
                {c.notes ? (
                  <span className="line-clamp-2" title={c.notes}>
                    {c.notes}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td className="text-muted-foreground py-2.5 pr-3">{c.nextAction ?? "—"}</td>
              {onEdit && (
                <td className="py-2.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    title="Edit call"
                    onClick={() => onEdit(c)}
                  >
                    <PencilLine />
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------- page */

const TAB_ACTIVE =
  "data-[state=active]:bg-brand-fixed-dim/20 data-[state=active]:text-brand-container data-[state=active]:shadow-none";

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useRole();
  const { lead, isLoading, notFound } = useLead(id);
  useShowLead(id);
  const [action, setAction] = useState<LeadAction>(null);
  const bringBack = useBringBack();
  const [editingCall, setEditingCall] = useState<Activity | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const deleteLead = useDeleteLead();
  const [completing, setCompleting] = useState(false);
  // Send SMS / Send WhatsApp through the CRM (the WhatsApp icon opens the user's own app).
  const messages = useLeadMessageActions(lead?.apiId != null ? { id: lead.apiId, name: lead.fullName } : null);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (notFound || !lead) {
    // Opened from an enrollment (batch sheet, Dues) that is still here: the
    // student moved to another workspace, and their enrollments stayed behind.
    const fromEnrollment = searchParams.get("enrollment") != null;
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">
          {fromEnrollment ? "This student moved to another workspace" : "Lead not found"}
        </h1>
        <p className="text-muted-foreground text-sm">
          {fromEnrollment ? (
            <>
              Their enrollments, payments and invoices stay in this workspace. Open the student from the workspace
              they moved to.
            </>
          ) : (
            <>
              The lead <span className="font-mono">{id}</span> could not be found.{" "}
              It may have been deleted or the link is broken.
            </>
          )}
        </p>
        <Button variant="outline" asChild>
          <Link to="/leads">
            <ArrowLeft /> Back to leads
          </Link>
        </Button>
      </div>
    );
  }

  const primary = lead.courseInterests.find((c) => c.isPrimary) ?? lead.courseInterests[0];
  const additional = lead.courseInterests.filter((c) => !c.isPrimary);
  const dyn = dynamicRows(lead.customData);
  // The earliest open follow-up (the list comes newest first).
  const nextFollowUp = lead.followUps
    .filter((f) => f.status === "pending" || f.status === "overdue")
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())[0];
  const calls = lead.activities.filter((a) => a.type === "call");
  // Tabs follow the user's view rights.
  const tabs = {
    overview: true,
    // Enquiries and the calls made about them, on one tab.
    enquiries: lead.apiId != null && (can("enquiries.view") || can("calls.view")),
    activity: true,
    followups: can("followups.view"),
    enrollment: can("enrollment.view"),
    payments: can("payment.view"),
    // The old Google Sheet's rows, every column.
    sheet: lead.apiId != null && !!lead.sheetRowsCount,
  };
  // Old links: ?tab=history is now Activity, ?tab=calls is on Enquiries.
  const OLD_TABS: Record<string, keyof typeof tabs> = { history: "activity", calls: "enquiries" };
  const asked = searchParams.get("tab");
  const askedTab = asked ? (OLD_TABS[asked] ?? (asked as keyof typeof tabs)) : null;
  const firstTab = askedTab && tabs[askedTab] ? askedTab : "overview";

  return (
    <div className="space-y-6">
      <Link to="/leads" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" /> Back to leads
      </Link>

      {/* Hero */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="bg-brand-fixed-dim/25 text-brand-container flex size-16 shrink-0 items-center justify-center rounded-xl text-xl font-bold">
              {lead.name ? initialsOf(lead.name) : <UserRound className="size-7" />}
            </span>
            <div className="space-y-2">
              {/* No name: the heading is blank; the username shows below. */}
              <h1 className={cn("text-2xl leading-8 font-semibold tracking-[-0.48px]", !lead.name && "sr-only")}>
                {lead.name || lead.fullName}
              </h1>
              <p className="text-muted-foreground text-sm">
                {lead.primaryPhone && formatPhone(lead.primaryPhone)}
                {lead.primaryPhone && lead.username && " · "}
                {lead.username && <CopyText text={lead.username} label="Username" className="align-bottom" />}
                {primary?.courseName && (lead.primaryPhone || lead.username ? " · " : "") + primary.courseName}
                {lead.assignedTo && (
                  <>
                    {" "}
                    · Assigned to{" "}
                    <span className="text-foreground font-medium">
                      {lead.assignedToName ?? "Not yet assigned"}
                    </span>
                  </>
                )}
              </p>
              <LeadPresence leadId={lead.id} />
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <StatusBadge name={lead.statusName} color={lead.statusColor} />
                <PriorityBadge name={lead.priorityName} color={lead.priorityColor} />
                <TagBadges tags={lead.tags} />
                {lead.visitedOffice && (
                  <Badge variant="brand">
                    <Building2 /> Visited office
                  </Badge>
                )}
                {lead.deadAt && (
                  <Badge variant="destructive" title={[lead.deadByName, formatDateTime(lead.deadAt)].filter(Boolean).join(" · ")}>
                    <Skull /> Dead lead · {lead.deadReason}
                  </Badge>
                )}
                {lead.parkedAs && !lead.deadAt && (
                  <Badge
                    variant="warning"
                    title={[lead.parkedByName, lead.parkedAt && formatDateTime(lead.parkedAt)].filter(Boolean).join(" · ")}
                  >
                    {PARKED_LABEL[lead.parkedAs]}
                  </Badge>
                )}
                <ScoreBar score={lead.score} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Contact quick actions (moved out of the old Contact card) */}
            {lead.primaryPhone && (
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" title={`Call ${formatPhone(lead.primaryPhone)}`} asChild>
                <a href={telHref(lead.primaryPhone)}>
                  <Phone />
                </a>
              </Button>
              <Button aria-keyshortcuts="W" variant="outline" size="icon" title="Message on WhatsApp" asChild>
                <a href={whatsappHref(lead.primaryPhone)} target="_blank" rel="noopener noreferrer">
                  <MessageCircle />
                </a>
              </Button>
              <Button variant="outline" size="icon" title="Copy phone" onClick={() => copy(lead.primaryPhone, "Phone")}>
                <Copy />
              </Button>
            </div>
            )}
            {can("email.send") && (
              <Button aria-keyshortcuts="M" variant="outline" onClick={() => setAction("email")}>
                <Mail /> Email
              </Button>
            )}
            {can("email.send") && lead.email && lead.apiId != null && <SendSyllabusButton leadId={lead.apiId} />}
            {messages.actions.map((a) => (
              <Button
                key={a.key}
                variant="outline"
                disabled={a.disabled}
                title={a.disabled ? `You don't have the right to ${a.label.toLowerCase()}` : undefined}
                onClick={a.onSelect}
              >
                {a.icon} {a.label}
              </Button>
            ))}
            {messages.dialog}
            {can("leads.log_activity") && (
              <>
                <Button aria-keyshortcuts="C" variant="outline" onClick={() => setAction("log_call")}>
                  <PhoneCall /> Log call
                </Button>
                <Button aria-keyshortcuts="F" variant="outline" onClick={() => setAction("follow_up")}>
                  <CalendarPlus /> Add follow-up
                </Button>
              </>
            )}
            {lead.isConverted && (
              <Badge variant="brand" className="gap-1">
                <GraduationCap className="size-3.5" /> Already a student
              </Badge>
            )}
            {lead.isConverted
              ? can("payment.record") && (
                  <Button aria-keyshortcuts="P" variant="outline" onClick={() => setAction("payment")}>
                    <Wallet /> Record payment
                  </Button>
                )
              : (can("enrollment.create") || can("enrollment.manage")) && (
                  <Button aria-keyshortcuts="S" variant="outline" onClick={() => setAction("convert")}>
                    <GraduationCap /> Convert to student
                  </Button>
                )}
            {(lead.deadAt || lead.parkedAs) && can("leads.edit") && lead.apiId != null && (
              <Button variant="outline" loading={bringBack.isPending} onClick={() => bringBack.mutate(lead.apiId as number)}>
                <Undo2 /> Bring back
              </Button>
            )}
            {can("leads.edit") && (
              <Button aria-keyshortcuts="E" variant="brand" onClick={() => navigate(`/leads/${lead.id}/edit`)}>
                <PencilLine /> Edit
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {lead.email && (
                  <DropdownMenuItem asChild>
                    <a href={`mailto:${lead.email}`}>
                      <Mail /> Email
                    </a>
                  </DropdownMenuItem>
                )}
                {can("leads.assign") && (
                  <DropdownMenuItem onSelect={() => setAction("assign")}>
                    <UserPlus /> Assign
                  </DropdownMenuItem>
                )}
                {can("leads.edit") && !lead.isConverted && !lead.deadAt && (
                  <DropdownMenuItem onSelect={() => setAction("mark_dead")}>
                    <Skull /> Move to Dead leads
                  </DropdownMenuItem>
                )}
                {/* A student moves with the student right; the preview explains a lead it can't move. */}
                {(lead.isConverted ? can("students.transfer") : can("leads.transfer")) && lead.apiId != null && (
                  <DropdownMenuItem onSelect={() => setAction("transfer")}>
                    <ArrowRightLeft /> Transfer to another workspace
                  </DropdownMenuItem>
                )}
                {lead.apiId != null && can("leads.delete") && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                      Delete
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </Card>

      {/* Unified record card: tab bar + all panels in one frame */}
      <Card className="gap-0 overflow-hidden py-0">
        <Tabs defaultValue={firstTab}>
          <TabsList className="h-auto w-full flex-wrap justify-start gap-1 rounded-none border-b bg-transparent p-2">
            <TabsTrigger value="overview" className={TAB_ACTIVE}>Overview</TabsTrigger>
            {tabs.enquiries && (
              <TabsTrigger value="enquiries" className={TAB_ACTIVE}>Enquiries</TabsTrigger>
            )}
            <TabsTrigger value="activity" className={TAB_ACTIVE}>Activity</TabsTrigger>
            {tabs.followups && (
              <TabsTrigger value="followups" className={TAB_ACTIVE}>Follow-ups</TabsTrigger>
            )}
            {tabs.enrollment && (
              <TabsTrigger value="enrollment" className={TAB_ACTIVE}>Enrollment</TabsTrigger>
            )}
            {tabs.payments && (
              <TabsTrigger value="payments" className={TAB_ACTIVE}>Payments</TabsTrigger>
            )}
            {tabs.sheet && (
              <TabsTrigger value="sheet" className={TAB_ACTIVE}>Sheet</TabsTrigger>
            )}
          </TabsList>

          <div className="p-5">
            {/* Overview */}
            <TabsContent value="overview" className="space-y-8">
              <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="space-y-6">
                <Section title="Lead details">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Fact label="Source" value={lead.sourceName ?? "—"} />
                    <Fact label="Campaign" value={lead.campaign ?? "—"} />
                    <Fact
                      label="Priority"
                      value={
                        lead.priority || lead.priorityName ? (
                          <PriorityBadge name={lead.priorityName} color={lead.priorityColor} />
                        ) : (
                          "—"
                        )
                      }
                    />
                    <Fact label="Created" value={formatDate(lead.createdAt)} />
                    <Fact
                      label="Last contacted"
                      value={lead.lastContactedAt ? formatDate(lead.lastContactedAt) : "—"}
                    />
                    <Fact label="Visited office" value={lead.visitedOffice ? "Yes" : "No"} />
                    {lead.heardFrom && <Fact label="Heard from" value={lead.heardFrom} />}
                  </div>
                </Section>

                <Section title="Course interest">
                  {primary ? (
                    <div className="space-y-2 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="bg-brand-fixed-dim/25 text-brand-container rounded-full px-2.5 py-0.5 text-xs font-semibold">
                          Primary
                        </span>
                        <span className="font-medium">{primary.courseName}</span>
                      </div>
                      {additional.map((c) => (
                        <div key={c.courseId} className="flex items-center gap-2">
                          <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
                            Also
                          </span>
                          <span>{c.courseName}</span>
                        </div>
                      ))}
                      {lead.joinType === "jrp" && lead.apiId != null && (
                        <div className="flex items-center gap-2">
                          <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-xs font-medium">
                            JRP batch
                          </span>
                          <JrpBatchControl
                            leadId={lead.apiId}
                            courseId={lead.primaryCourseId}
                            batchId={lead.preferredBatchId}
                            batchName={lead.preferredBatchName}
                            canEdit={can("leads.edit")}
                          />
                        </div>
                      )}
                      {(lead.customData.preferredLearningMode ||
                        lead.customData.preferredShift ||
                        lead.customData.preferredCourseDuration) && (
                        <p className="text-muted-foreground text-xs">
                          {[
                            lead.customData.preferredLearningMode &&
                              labelOf(LEARNING_MODES, lead.customData.preferredLearningMode),
                            lead.customData.preferredShift && labelOf(SHIFTS, lead.customData.preferredShift),
                            lead.customData.preferredCourseDuration?.replace(/_/g, " "),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm">No course interest recorded.</p>
                  )}
                </Section>

                {dyn.length > 0 && (
                  <Section title="Type-specific information">
                    <div className="grid gap-3 sm:grid-cols-2">
                      {dyn.map((r) => (
                        <Fact key={r.label} label={r.label} value={r.value} />
                      ))}
                    </div>
                  </Section>
                )}
              </div>

              <div className="space-y-6">
                <Section title="Contact">
                  <div className="rounded-lg border px-3 py-1">
                    <InfoRow label="Phone" value={lead.primaryPhone ? formatPhone(lead.primaryPhone) : "—"} />
                    {lead.username && <InfoRow label="Username" value={lead.username} />}
                    {lead.secondaryPhone && (
                      <InfoRow label="Alt. phone" value={formatPhone(lead.secondaryPhone)} />
                    )}
                    <InfoRow label="Email" value={lead.email ?? "—"} />
                    <InfoRow label="Address" value={lead.address ?? lead.city ?? "—"} />
                    {(lead.cityName || lead.provinceName) && (
                      <InfoRow
                        label="Location"
                        value={[lead.cityName, lead.provinceName].filter(Boolean).join(", ")}
                      />
                    )}
                    {lead.landmark && <InfoRow label="Landmark" value={lead.landmark} />}
                  </div>
                </Section>

                {tabs.followups && (
                <Section title="Follow-up">
                  {nextFollowUp ? (
                    <div className="bg-surface-container-low rounded-lg border p-4">
                      <p
                        className={cn(
                          "font-headline text-lg font-semibold",
                          isOverdue(nextFollowUp.dueAt) && "text-destructive",
                        )}
                      >
                        {relativeToToday(nextFollowUp.dueAt)}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {[formatDue(nextFollowUp.dueAt), nextFollowUp.assignedTo].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-1 text-sm">{nextFollowUp.purpose}</p>
                      {can("leads.log_activity") && (
                        <div className="mt-3 flex gap-1.5">
                          {can("followups.complete") && lead.apiId != null && (
                            <FollowUpOwnerButton
                              leadApiId={lead.apiId}
                              followUp={nextFollowUp}
                              onComplete={() => setCompleting(true)}
                            />
                          )}
                          <Button size="sm" variant="ghost" onClick={() => setAction("follow_up")}>
                            Reschedule
                          </Button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm">No follow-up scheduled.</p>
                  )}
                </Section>
                )}

                {lead.apiId != null && <LeadTasks leadId={lead.apiId} leadName={lead.name} />}

                {lead.apiId != null && (
                  <CounsellingSessionsPanel
                    leadId={lead.apiId}
                    leadName={lead.name || lead.fullName}
                    visited={lead.visitedOffice}
                    converted={lead.isConverted}
                  />
                )}

                <Section title="Notes">
                  <LeadNotes lead={lead} heading={false} />
                </Section>
              </div>
              </div>
            </TabsContent>

            {/* Activity: everything about the person, newest first */}
            <TabsContent value="activity" className="space-y-6">
              {lead.apiId != null && <LeadTimeline leadId={lead.apiId} />}
            </TabsContent>

            {/* The old Google Sheet's rows */}
            {tabs.sheet && lead.apiId != null && (
              <TabsContent value="sheet" className="max-w-3xl">
                <SheetRows leadId={lead.apiId} />
              </TabsContent>
            )}

            {/* Follow-ups */}
            {tabs.followups && (
            <TabsContent value="followups">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-sm">
                  {lead.followUps.length} follow-up{lead.followUps.length === 1 ? "" : "s"}
                </p>
                {can("leads.log_activity") && (
                  <Button size="sm" variant="outline" onClick={() => setAction("follow_up")}>
                    <CalendarPlus /> Add follow-up
                  </Button>
                )}
              </div>
              {lead.apiId != null ? (
                <LeadFollowUps leadApiId={lead.apiId} leadName={lead.fullName} />
              ) : (
                <p className="text-muted-foreground py-8 text-center text-sm">No follow-ups scheduled.</p>
              )}
            </TabsContent>
            )}

            {/* Enquiries */}
            {tabs.enquiries && lead.apiId != null && (
              <TabsContent value="enquiries" className="space-y-8">
                {can("enquiries.view") && <EnquiriesPanel leadId={lead.apiId} />}
                {can("calls.view") && (
                  <Section
                    title="Calls"
                    action={
                      can("leads.log_activity") && (
                        <Button variant="outline" size="sm" onClick={() => setAction("log_call")}>
                          <PhoneCall /> Log call
                        </Button>
                      )
                    }
                  >
                    <CallHistory
                      leadId={lead.apiId}
                      calls={calls}
                      onEdit={can("leads.log_activity") ? setEditingCall : undefined}
                    />
                  </Section>
                )}
              </TabsContent>
            )}

            {/* Enrollment */}
            {tabs.enrollment && (
              <TabsContent value="enrollment">
                <EnrollmentsPanel
                  leadId={lead.apiId}
                  primaryCourseId={lead.primaryCourseId}
                  canManage={can("enrollment.manage")}
                />
              </TabsContent>
            )}

            {/* Payments */}
            {tabs.payments && (
              <TabsContent value="payments">
                <LeadPaymentsPanel leadId={lead.apiId} />
              </TabsContent>
            )}
          </div>
        </Tabs>
      </Card>

      <LeadActionDialogs
        action={action}
        lead={lead}
        onClose={() => setAction(null)}
        onMoved={() => navigate("/leads")}
      />
      <CompleteFollowUpDialog
        open={completing && nextFollowUp != null}
        onClose={() => setCompleting(false)}
        target={
          lead.apiId != null && nextFollowUp
            ? {
                leadApiId: lead.apiId,
                followupId: Number(nextFollowUp.id.replace(/\D/g, "")),
                leadName: lead.fullName,
                purpose: nextFollowUp.purpose,
                time: splitFollowUp(nextFollowUp.dueAt).time,
                isConverted: lead.isConverted,
                statusId: lead.statusId,
                courseId: lead.primaryCourseId,
              }
            : null
        }
      />
      {lead.apiId != null && (
        <EditCallDialog
          leadId={lead.apiId}
          call={editingCall}
          onClose={() => setEditingCall(null)}
        />
      )}
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{lead.fullName}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This moves the lead to the recycle bin (soft delete). It can be restored or permanently
              purged by an administrator.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (lead.apiId != null)
                  deleteLead.mutate(lead.apiId, { onSuccess: () => navigate("/leads") });
                setDeleteOpen(false);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
