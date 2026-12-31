import {
  ArrowRightLeft,
  BookText,
  Building2,
  CalendarClock,
  CalendarPlus,
  GraduationCap,
  Mail,
  Maximize2,
  MessageCircle,
  PencilLine,
  Phone,
  PhoneCall,
  PhoneMissed,
  Skull,
  Tag,
  ThumbsDown,
  Undo2,
  UserPlus,
  Wallet,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { CopyText } from "@/components/copy-text";
import { OriginBadge } from "@/components/origin-badge";
import { SourceIcon } from "@/components/source-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { LeadPresence } from "@/components/live/presence";
import { useShowLead } from "@/lib/live/presence";
import { useRole } from "@/context/role";
import { useBringBack, useLead, useLeadEnrollments, useUpdateLead } from "@/hooks/use-leads";
import { useLeadMessageActions } from "@/hooks/use-lead-message-actions";
import {
  formatDate,
  formatDateTime,
  formatDue,
  formatNPR,
  formatPhone,
  isOverdue,
  relativeToToday,
  splitFollowUp,
} from "@/lib/leads-format";
import { telHref, whatsappHref } from "@/lib/phone";
import { PARKED_LABEL } from "@/lib/lead-parked";
import { cn } from "@/lib/utils";
import { CompleteFollowUpDialog } from "@/pages/follow-ups/complete-follow-up-dialog";
import { FollowUpOwnerButton } from "@/pages/follow-ups/follow-up-owner-button";
import { PhysicalCounsellingDialog } from "@/pages/physical-counselling/counselling-dialog";
import { Segmented } from "@/components/segmented";
import { JOIN_LABEL, JOIN_TYPES } from "@/lib/join-type";
import { JrpBatchControl } from "./jrp-batch-control";
import type { JoinType } from "@/types";
import { RecentActivity } from "./lead-activity";
import type { LeadAction } from "./lead-action-dialogs";
import { PriorityBadge, StatusBadge, TagBadges } from "./lead-badges";
import { LeadNotes } from "./lead-notes";
import { AssignYourselfDialog } from "./assign-yourself";
import { useCounselorCheck } from "./use-counselor-check";
import { useCallNotReceived } from "./use-call-not-received";
import { useMarkAction } from "./use-mark-action";
import { NextBatchMark } from "./next-batch-fields";
import type { ApiLeadAction } from "@/types/leads-api";
import { SheetRows } from "./sheet-rows";
import { SendSyllabusButton } from "./send-syllabus-button";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="min-w-0 text-right font-medium break-words">{children}</span>
    </div>
  );
}

/** Normal, JRP or OTJ, changed right here. The listed fee of a new enrollment follows it. */
function JoinsAsControl({ leadId, joinType, canEdit }: { leadId: number; joinType: JoinType; canEdit: boolean }) {
  const update = useUpdateLead();
  if (!canEdit) return <>{JOIN_LABEL[joinType]}</>;
  return (
    <Segmented
      label="Joins as"
      options={JOIN_TYPES.map((j) => ({ value: j.value, label: j.label, title: j.hint }))}
      value={joinType}
      disabled={update.isPending}
      onChange={(v) => update.mutate({ id: leadId, payload: { join_type: v } })}
    />
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h3 className="font-headline mb-2 text-sm font-semibold">{children}</h3>;
}

/**
 * Turn Visited office on or off right here: on makes the lead a Walk-in.
 * On asks for the physical counselling remarks first (saving them turns it on);
 * off stays a plain edit.
 */
function VisitedOfficeSwitch({
  leadId,
  visited,
  leadName,
  converted,
}: {
  leadId: number;
  visited: boolean;
  leadName?: string;
  converted?: boolean;
}) {
  const update = useUpdateLead();
  const [counselling, setCounselling] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
      <Label htmlFor="panel-visited-office" className="inline-flex items-center gap-2">
        <Building2 className="text-muted-foreground size-4" /> Visited office
      </Label>
      <Switch
        id="panel-visited-office"
        checked={visited}
        disabled={update.isPending}
        onCheckedChange={(on) =>
          on ? setCounselling(true) : update.mutate({ id: leadId, payload: { visited_office: false } })
        }
      />
      <PhysicalCounsellingDialog
        open={counselling}
        onClose={() => setCounselling(false)}
        leadId={leadId}
        leadName={leadName}
        converted={converted}
      />
    </div>
  );
}

/** A student's money across their open enrollments: what to receive, paid and left. */
function MoneyStrip({ leadId }: { leadId: number }) {
  const { enrollments, isLoading } = useLeadEnrollments(leadId);
  if (isLoading) return <Skeleton className="h-16 w-full rounded-lg" />;
  const open = enrollments.filter((e) => e.status !== "cancelled" && e.status !== "pending");
  if (open.length === 0) return null;
  const n = (v?: string | null) => Number(v ?? 0);
  const total = open.reduce(
    (t, e) => t + n(e.agreed_amount) + n(e.extra_charges_total) - n(e.discounts_total) - n(e.write_offs_total),
    0,
  );
  const paid = open.reduce((t, e) => t + n(e.total_paid) - n(e.refunds_total), 0);
  const balance = open.reduce((t, e) => t + n(e.remaining_amount), 0);
  const tiles = [
    { label: "Total", value: total },
    { label: "Paid", value: paid },
    { label: "Balance", value: balance, tone: balance > 0 ? "text-destructive" : undefined },
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {tiles.map((t) => (
        <div key={t.label} className="bg-surface-container-low rounded-lg border px-3 py-2">
          <p className="text-muted-foreground text-xs">{t.label}</p>
          <p className={cn("text-sm font-semibold tabular-nums", t.tone)}>
            {formatNPR(Math.round(t.value * 100) / 100)}
          </p>
        </div>
      ))}
    </div>
  );
}

/**
 * The lead's key facts and most-used actions, beside the list. The expand
 * button opens the full lead page.
 */
export function LeadSidePanel({
  leadId,
  open,
  onClose,
  onAction,
}: {
  /** Kept while the panel slides out, so it does not go blank. */
  leadId: string | null;
  open: boolean;
  onClose: () => void;
  onAction: (action: LeadAction, id: string) => void;
}) {
  const { can } = useRole();
  const { lead, isLoading, notFound } = useLead(leadId ?? undefined);
  // Others see this lead is open here while the panel is.
  useShowLead(open ? leadId : null);
  const [completing, setCompleting] = useState(false);
  const notReceived = useCallNotReceived(lead ?? null);
  // Only the counselor logs a call: anyone else assigns themselves first.
  const counselor = useCounselorCheck(lead);
  // The one-tap step waiting for "assign yourself" first.
  const [askAssign, setAskAssign] = useState<(() => void) | null>(null);
  const asCounselor = (run: () => void) => (counselor.needed ? setAskAssign(() => run) : run());
  const marker = useMarkAction(lead ?? null, { canMove: can("leads.edit"), enabled: open });
  // The Interested in next batch chip, asking which batch.
  const [batchFor, setBatchFor] = useState<ApiLeadAction | null>(null);
  const bringBack = useBringBack();
  // Send SMS / Send WhatsApp through the CRM (the WhatsApp button above opens the user's own app).
  const messages = useLeadMessageActions(
    lead?.apiId != null ? { id: lead.apiId, name: lead.fullName } : null,
  );

  const nextFollowUp = lead?.followUps
    .filter((f) => f.status === "pending" || f.status === "overdue")
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())[0];
  const course =
    lead?.courseInterests.find((c) => c.isPrimary)?.courseName ?? lead?.courseInterests[0]?.courseName;
  const canLog = can("leads.log_activity");

  return (
    <Sheet open={open && leadId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-lg" aria-describedby={undefined}>
        {leadId && (
          <Button aria-keyshortcuts="O"
            variant="ghost"
            size="icon"
            className="text-muted-foreground absolute top-3.5 right-12 size-8"
            title="Open full page"
            asChild
          >
            <Link to={`/leads/${leadId}`} aria-label="Open full page">
              <Maximize2 className="size-4" />
            </Link>
          </Button>
        )}

        {isLoading || (!lead && !notFound) ? (
          <>
            <SheetHeader className="pr-24">
              <SheetTitle className="sr-only">Lead</SheetTitle>
              <Skeleton className="h-12 w-56" />
            </SheetHeader>
            <SheetBody className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </SheetBody>
          </>
        ) : !lead ? (
          <SheetHeader className="pr-24">
            <SheetTitle>Lead not found</SheetTitle>
          </SheetHeader>
        ) : (
          <>
            <SheetHeader className="gap-3 pr-24">
              <div className="min-w-0">
                {/* No name: the title is blank; the username shows below. */}
                <SheetTitle className={cn("truncate", !lead.name && "sr-only")}>{lead.name || lead.fullName}</SheetTitle>
                <div className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
                  <SourceIcon name={lead.sourceName} campaign={lead.campaign} />
                  {lead.primaryPhone && (
                <CopyText
                  text={lead.primaryPhone}
                  display={formatPhone(lead.primaryPhone)}
                  label="Phone"
                  className="shrink-0"
                />
              )}
                  {lead.primaryPhone && lead.username && <span>·</span>}
                  {lead.username && <CopyText text={lead.username} label="Username" />}
                  {!lead.primaryPhone && !lead.username && <span>—</span>}
                </div>
              </div>
              {(lead.origin || lead.statusName || lead.priorityName || lead.isConverted || lead.deadAt || lead.parkedAs || lead.onLedger || lead.tags?.length) && (
              <div className="flex flex-wrap items-center gap-1.5">
                <OriginBadge origin={lead.origin} sourceName={lead.sourceName} />
                {lead.statusName && <StatusBadge name={lead.statusName} color={lead.statusColor} />}
                {lead.priorityName && <PriorityBadge name={lead.priorityName} color={lead.priorityColor} />}
                {lead.visitedOffice && (
                  <Badge variant="brand">
                    <Building2 /> Visited office
                  </Badge>
                )}
                {lead.isConverted && (
                  <Badge variant="brand">
                    <GraduationCap /> Student
                  </Badge>
                )}
                {lead.deadAt && (
                  <Badge variant="destructive">
                    <Skull /> Dead lead
                  </Badge>
                )}
                {lead.parkedAs && !lead.deadAt && <Badge variant="warning">{PARKED_LABEL[lead.parkedAs]}</Badge>}
                {lead.onLedger && (
                  <Badge variant="outline">
                    <BookText /> Ledger
                  </Badge>
                )}
                <TagBadges tags={lead.tags} />
              </div>
              )}
              <LeadPresence leadId={lead.id} />
            </SheetHeader>

            <SheetBody className="space-y-6">
              {lead.deadAt && (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{lead.deadReason}</p>
                    <p className="text-muted-foreground text-xs">
                      {[lead.deadByName, formatDateTime(lead.deadAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {can("leads.edit") && lead.apiId != null && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={bringBack.isPending}
                      onClick={() => bringBack.mutate(lead.apiId as number)}
                    >
                      <Undo2 /> Bring back
                    </Button>
                  )}
                </div>
              )}
              {lead.parkedAs && !lead.deadAt && (
                <div className="flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{PARKED_LABEL[lead.parkedAs]}</p>
                    <p className="text-muted-foreground text-xs">
                      {[lead.parkedByName, lead.parkedAt && formatDateTime(lead.parkedAt)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {can("leads.edit") && lead.apiId != null && (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={bringBack.isPending}
                      onClick={() => bringBack.mutate(lead.apiId as number)}
                    >
                      <Undo2 /> Bring back
                    </Button>
                  )}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                {(lead.primaryPhone || can("email.send")) && (
                  <div className="col-span-2 flex gap-2 [&>*]:flex-1">
                    {lead.primaryPhone && (
                      <>
                        <Button variant="outline" asChild>
                          <a href={telHref(lead.primaryPhone)}>
                            <Phone /> Call
                          </a>
                        </Button>
                        <Button variant="outline" asChild>
                          <a href={whatsappHref(lead.primaryPhone)} target="_blank" rel="noopener noreferrer">
                            <MessageCircle /> WhatsApp
                          </a>
                        </Button>
                      </>
                    )}
                    {can("email.send") && (
                      <Button aria-keyshortcuts="M" variant="outline" onClick={() => onAction("email", lead.id)}>
                        <Mail /> Email
                      </Button>
                    )}
                    {can("email.send") && lead.email && lead.apiId != null && (
                      <SendSyllabusButton leadId={lead.apiId} />
                    )}
                  </div>
                )}
                {messages.actions.length > 0 && (
                  <div className="col-span-2 flex gap-2 [&>*]:flex-1">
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
                  </div>
                )}
                {canLog && (
                  <>
                    <Button aria-keyshortcuts="C" variant="outline" onClick={() => onAction("log_call", lead.id)}>
                      <PhoneCall /> Log call
                    </Button>
                    <Button aria-keyshortcuts="F" variant="outline" onClick={() => onAction("follow_up", lead.id)}>
                      <CalendarPlus /> Follow-up
                    </Button>
                    <div className="col-span-2 flex flex-wrap gap-1.5">
                      <Chip
                        onClick={() => asCounselor(() => void notReceived.record())}
                        disabled={notReceived.pending}
                      >
                        <PhoneMissed /> Call not received
                      </Chip>
                      {!lead.isConverted &&
                        !lead.deadAt &&
                        marker.actions.map((a) => (
                          <Chip
                            key={a.id}
                            active={lead.actionId === a.id}
                            disabled={marker.pending}
                            onClick={() =>
                              // Next batch asks which batch first (again to change it).
                              a.kind === "next_batch"
                                ? asCounselor(() => setBatchFor(a))
                                : lead.actionId !== a.id && asCounselor(() => void marker.mark(a))
                            }
                          >
                            {a.kind === "not_interested" ? (
                              <ThumbsDown />
                            ) : a.kind === "next_batch" ? (
                              <CalendarClock />
                            ) : (
                              <Tag />
                            )}
                            {a.name}
                          </Chip>
                        ))}
                      {can("leads.edit") && !lead.isConverted && !lead.deadAt && (
                        <Chip onClick={() => onAction("mark_dead", lead.id)}>
                          <Skull /> Move to Dead leads
                        </Chip>
                      )}
                      {(lead.isConverted ? can("students.transfer") : can("leads.transfer")) &&
                        lead.apiId != null && (
                        <Chip onClick={() => onAction("transfer", lead.id)}>
                          <ArrowRightLeft /> Transfer
                        </Chip>
                      )}
                    </div>
                    {batchFor && (
                      <NextBatchMark
                        key={batchFor.id}
                        action={batchFor}
                        courseId={lead.primaryCourseId != null ? Number(lead.primaryCourseId) : null}
                        courseName={course}
                        pending={marker.pending}
                        mark={marker.mark}
                        onDone={() => setBatchFor(null)}
                      />
                    )}
                  </>
                )}
                {lead.isConverted
                  ? can("payment.record") && (
                      <Button aria-keyshortcuts="P" variant="brand" className="col-span-2" onClick={() => onAction("payment", lead.id)}>
                        <Wallet /> Record payment
                      </Button>
                    )
                  : (can("enrollment.create") || can("enrollment.manage")) && (
                      <Button aria-keyshortcuts="S" variant="brand" className="col-span-2" onClick={() => onAction("convert", lead.id)}>
                        <GraduationCap /> Convert to student
                      </Button>
                    )}
              </div>

              {can("leads.edit") && lead.apiId != null && (
                <VisitedOfficeSwitch
                  leadId={lead.apiId}
                  visited={!!lead.visitedOffice}
                  leadName={lead.name || lead.fullName}
                  converted={lead.isConverted}
                />
              )}

              {lead.isConverted && lead.apiId != null && can("payment.view") && <MoneyStrip leadId={lead.apiId} />}

              {can("followups.view") && (
                <section>
                  <Heading>Next follow-up</Heading>
                  {nextFollowUp ? (
                    <div className="bg-surface-container-low rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className={cn("font-semibold", isOverdue(nextFollowUp.dueAt) && "text-destructive")}>
                            {relativeToToday(nextFollowUp.dueAt)}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {[formatDue(nextFollowUp.dueAt), nextFollowUp.assignedTo].filter(Boolean).join(" · ")}
                          </p>
                          {nextFollowUp.purpose && <p className="mt-1 text-sm">{nextFollowUp.purpose}</p>}
                        </div>
                        {canLog && can("followups.complete") && lead.apiId != null && (
                          <FollowUpOwnerButton
                            leadApiId={lead.apiId}
                            followUp={nextFollowUp}
                            onComplete={() => setCompleting(true)}
                          />
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-muted-foreground text-sm">None scheduled</p>
                  )}
                </section>
              )}

              <LeadNotes lead={lead} />

              {lead.apiId != null && (
                <section>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Heading>Activity</Heading>
                    <Link
                      to={`/leads/${lead.id}?tab=activity`}
                      className="text-brand -mt-2 text-xs font-medium hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                  <RecentActivity leadId={lead.apiId} />
                </section>
              )}

              <section>
                <Heading>Details</Heading>
                <div className="divide-y rounded-lg border px-3">
                  <Row label="Course">{course ?? "—"}</Row>
                  {lead.apiId != null && (
                    <Row label="Joins as">
                      <JoinsAsControl
                        leadId={lead.apiId}
                        joinType={lead.joinType ?? "normal"}
                        canEdit={can("leads.edit")}
                      />
                    </Row>
                  )}
                  {lead.apiId != null && lead.joinType === "jrp" && (
                    <Row label="Batch">
                      <JrpBatchControl
                        leadId={lead.apiId}
                        courseId={lead.primaryCourseId}
                        batchId={lead.preferredBatchId}
                        batchName={lead.preferredBatchName}
                        canEdit={can("leads.edit")}
                      />
                    </Row>
                  )}
                  {!!lead.otj?.length && (
                    <Row label="OTJ batch">
                      {lead.otj[0].partner_name} · {lead.otj[0].otj_batch_name}
                    </Row>
                  )}
                  <Row label="Source">{lead.sourceName ?? "—"}</Row>
                  {lead.campaign && <Row label="Campaign">{lead.campaign}</Row>}
                  <Row label="Assigned to">
                    <span className="inline-flex items-center gap-1.5">
                      {lead.assignedTo ? lead.assignedToName ?? "—" : "Not yet assigned"}
                      {can("leads.assign") && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-6"
                          title="Assign"
                          onClick={() => onAction("assign", lead.id)}
                        >
                          <UserPlus className="size-3.5" />
                        </Button>
                      )}
                    </span>
                  </Row>
                  {lead.email && <Row label="Email">{lead.email}</Row>}
                  <Row label="Last contact">{lead.lastContactedAt ? relativeToToday(lead.lastContactedAt) : "—"}</Row>
                  <Row label="Created">{formatDate(lead.createdAt)}</Row>
                </div>
              </section>

              {!!lead.sheetRowsCount && lead.apiId != null && (
                <section>
                  <Heading>Sheet</Heading>
                  <SheetRows leadId={lead.apiId} />
                </section>
              )}

            </SheetBody>

            <SheetFooter>
              <Button variant="outline" className="flex-1" asChild>
                <Link to={`/leads/${lead.id}`}>
                  <Maximize2 /> Open full page
                </Link>
              </Button>
              {can("leads.edit") && (
                <Button aria-keyshortcuts="E" variant="brand" className="flex-1" asChild>
                  <Link to={`/leads/${lead.id}/edit`}>
                    <PencilLine /> Edit
                  </Link>
                </Button>
              )}
            </SheetFooter>
          </>
        )}
      </SheetContent>
      <CompleteFollowUpDialog
        open={completing && nextFollowUp != null}
        onClose={() => setCompleting(false)}
        target={
          lead?.apiId != null && nextFollowUp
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
      <AssignYourselfDialog
        lead={lead}
        open={askAssign != null}
        onCancel={() => setAskAssign(null)}
        onAssigned={() => {
          const run = askAssign;
          setAskAssign(null);
          counselor.assigned();
          run?.();
        }}
      />
    </Sheet>
  );
}
