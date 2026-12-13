import {
  ArrowLeft,
  Building2,
  CalendarPlus,
  Globe,
  Mail,
  MessageCircle,
  MoreHorizontal,
  PencilLine,
  Phone,
  PhoneCall,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { LeadPresence } from "@/components/live/presence";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useContacts, useDeleteContact, useOrganization } from "@/hooks/use-b2b";
import { useLead } from "@/hooks/use-leads";
import { formatDate, formatDue, formatPhone, isOverdue, relativeToToday, splitFollowUp } from "@/lib/leads-format";
import { useShowLead } from "@/lib/live/presence";
import { telHref, whatsappHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { CompleteFollowUpDialog } from "@/pages/follow-ups/complete-follow-up-dialog";
import { FollowUpOwnerButton } from "@/pages/follow-ups/follow-up-owner-button";
import { EmailComposer, type ComposeLead } from "@/pages/leads/components/email-composer";
import { LeadActionDialogs, type LeadAction } from "@/pages/leads/components/lead-action-dialogs";
import { LeadNotes } from "@/pages/leads/components/lead-notes";
import { LeadTimeline } from "@/pages/leads/components/lead-timeline";
import type { ApiLeadContact } from "@/types/b2b";
import type { ApiLead } from "@/types/leads-api";
import { ContactDialog } from "./contact-dialog";
import { OrganizationFormDialog } from "./organization-form-dialog";
import { targetOf } from "./org-helpers";
import { StageSelect } from "./parts";
import { ExpensesSection, TrainingsSection, VisitsSection } from "./work-sections";
import { LeadTasks } from "@/components/tasks/lead-tasks";

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className="min-w-0 text-right font-medium break-words">{children}</span>
    </div>
  );
}

const hrefOf = (site: string) => (/^https?:\/\//i.test(site) ? site : `https://${site}`);

/** Who an email can go to: the organization's address and the contact people who take email. */
function mailChoices(org: ApiLead, contacts: ApiLeadContact[], first?: ApiLeadContact): ComposeLead["choices"] {
  const people = contacts.filter((c) => c.email && !c.no_email);
  const ordered = first ? [first, ...people.filter((c) => c.id !== first.id)] : people;
  const list = ordered.map((c) => ({ label: c.name, email: c.email }));
  if (org.email) {
    const orgChoice = { label: org.full_name || "Organization", email: org.email };
    if (first) list.push(orgChoice);
    else list.unshift(orgChoice);
  }
  // One address once.
  return list.filter((c, i) => list.findIndex((o) => o.email.toLowerCase() === c.email.toLowerCase()) === i);
}

/** One B2B lead: the organization, its contact people, follow-up, notes and history. */
export default function OrganizationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const numId = id && /^\d+$/.test(id) ? Number(id) : undefined;
  const navigate = useNavigate();
  const { can } = useRole();
  const orgQ = useOrganization(numId);
  const { lead } = useLead(id);
  const contactsQ = useContacts(numId);
  useShowLead(id);
  const [action, setAction] = useState<LeadAction>(null);
  const [editing, setEditing] = useState(false);
  const [contactDialog, setContactDialog] = useState<{ contact: ApiLeadContact | null } | null>(null);
  const [removing, setRemoving] = useState<ApiLeadContact | null>(null);
  const [mailTo, setMailTo] = useState<{ first?: ApiLeadContact } | null>(null);
  const [completing, setCompleting] = useState(false);
  const removeContact = useDeleteContact(numId ?? 0);

  if (orgQ.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const org = orgQ.data;
  if (!org || numId == null) {
    return (
      <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-center">
        <h1 className="text-xl font-semibold">Organization not found</h1>
        <Button variant="outline" asChild>
          <Link to="/leads">
            <ArrowLeft /> Back to organizations
          </Link>
        </Button>
      </div>
    );
  }

  const contacts = contactsQ.data ?? [];
  const name = org.full_name || org.reference_number || "Organization";
  const phone = org.phone || contacts.find((c) => c.phone)?.phone || "";
  const canEdit = can("leads.edit");
  const canMail = can("email.send");
  const choices = mailChoices(org, contacts, mailTo?.first);
  const followUps = lead?.followUps ?? [];
  const nextFollowUp = followUps
    .filter((f) => f.status === "pending" || f.status === "overdue")
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())[0];

  return (
    <div className="space-y-6">
      <Link to="/leads" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
        <ArrowLeft className="size-4" /> Back to organizations
      </Link>

      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <span className="bg-brand-fixed-dim/25 text-brand-container flex size-14 shrink-0 items-center justify-center rounded-xl">
              <Building2 className="size-7" />
            </span>
            <div className="min-w-0 space-y-2">
              <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">{name}</h1>
              <p className="text-muted-foreground text-sm">
                {[org.sector_name, org.address].filter(Boolean).join(" · ") || "—"}
                {org.assigned_counselor_name && (
                  <>
                    {" "}
                    · Owner <span className="text-foreground font-medium">{org.assigned_counselor_name}</span>
                  </>
                )}
              </p>
              <LeadPresence leadId={numId} />
              <StageSelect lead={org} disabled={!canEdit} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {phone && (
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon" title={`Call ${formatPhone(phone)}`} asChild>
                  <a href={telHref(phone)}>
                    <Phone />
                  </a>
                </Button>
                <Button variant="outline" size="icon" title="Message on WhatsApp" asChild>
                  <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer">
                    <MessageCircle />
                  </a>
                </Button>
              </div>
            )}
            {canMail && (
              <Button aria-keyshortcuts="M" variant="outline" onClick={() => setMailTo({})}>
                <Mail /> Email
              </Button>
            )}
            {can("calls.log") && (
              <Button aria-keyshortcuts="C" variant="outline" onClick={() => setAction("log_call")}>
                <PhoneCall /> Log call
              </Button>
            )}
            {can("followups.add") && (
              <Button aria-keyshortcuts="F" variant="outline" onClick={() => setAction("follow_up")}>
                <CalendarPlus /> Add follow-up
              </Button>
            )}
            {canEdit && (
              <Button aria-keyshortcuts="E" variant="brand" onClick={() => setEditing(true)}>
                <PencilLine /> Edit
              </Button>
            )}
            {(can("leads.assign") || can("leads.delete")) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="rounded-full" aria-label="More">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {can("leads.assign") && (
                    <DropdownMenuItem onSelect={() => setAction("assign")}>
                      <UserPlus /> Change owner
                    </DropdownMenuItem>
                  )}
                  {can("leads.delete") && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => setAction("delete")}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="min-w-0 space-y-6">
          <Section
            title={`Contact people${contacts.length ? ` · ${contacts.length}` : ""}`}
            action={
              canEdit && (
                <Button size="sm" variant="outline" onClick={() => setContactDialog({ contact: null })}>
                  <Plus /> Add
                </Button>
              )
            }
          >
            {contactsQ.isLoading ? (
              <Skeleton className="h-14 w-full" />
            ) : contacts.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center text-sm">No contact people yet.</p>
            ) : (
              <ul className="divide-border divide-y rounded-lg border">
                {contacts.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {c.name}
                        {c.designation && <span className="text-muted-foreground font-normal"> · {c.designation}</span>}
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {[c.phone && formatPhone(c.phone), c.email && (c.no_email ? `${c.email} (don't email)` : c.email)]
                          .filter(Boolean)
                          .join(" · ") || "—"}
                      </p>
                      {c.notes && <p className="text-muted-foreground mt-0.5 text-xs whitespace-pre-line">{c.notes}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {c.phone && (
                        <>
                          <Button size="icon" variant="ghost" className="size-8" title={`Call ${c.name}`} asChild>
                            <a href={telHref(c.phone)}>
                              <Phone />
                            </a>
                          </Button>
                          <Button size="icon" variant="ghost" className="size-8" title="Message on WhatsApp" asChild>
                            <a href={whatsappHref(c.phone)} target="_blank" rel="noopener noreferrer">
                              <MessageCircle />
                            </a>
                          </Button>
                        </>
                      )}
                      {canMail && c.email && !c.no_email && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          title={`Email ${c.name}`}
                          onClick={() => setMailTo({ first: c })}
                        >
                          <Mail />
                        </Button>
                      )}
                      {canEdit && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button size="icon" variant="ghost" className="size-8" aria-label={`More for ${c.name}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setContactDialog({ contact: c })}>
                              <PencilLine /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(c)}>
                              <Trash2 /> Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {can("trainings.view") && <TrainingsSection org={org} />}
          {can("visits.view") && <VisitsSection org={org} />}
          {can("expenses.view") && <ExpensesSection org={org} />}
          <LeadTasks leadId={org.id} leadName={org.full_name} card />

          <Section title="Activity">
            <LeadTimeline leadId={numId} />
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="Details">
            <div className="rounded-lg border px-3 py-1">
              <Row label="Phone">
                {org.phone ? (
                  <a href={telHref(org.phone)} className="hover:underline">
                    {formatPhone(org.phone)}
                  </a>
                ) : (
                  "—"
                )}
              </Row>
              {org.secondary_phone && (
                <Row label="Second phone">
                  <a href={telHref(org.secondary_phone)} className="hover:underline">
                    {formatPhone(org.secondary_phone)}
                  </a>
                </Row>
              )}
              <Row label="Email">{org.email || "—"}</Row>
              <Row label="Website">
                {org.website ? (
                  <a href={hrefOf(org.website)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                    <Globe className="size-3.5" /> {org.website.replace(/^https?:\/\//i, "").replace(/\/$/, "")}
                  </a>
                ) : (
                  "—"
                )}
              </Row>
              <Row label="Location">{org.address || "—"}</Row>
              <Row label="Sector">{org.sector_name || "—"}</Row>
              <Row label="Source">{org.source_name || "—"}</Row>
              <Row label="Added">{formatDate(org.created_at)}</Row>
            </div>
          </Section>

          {can("followups.view") && (
            <Section title="Next follow-up">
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
                  <div className="mt-3 flex gap-1.5">
                    {can("followups.complete") && (
                      <FollowUpOwnerButton
                        leadApiId={numId}
                        followUp={nextFollowUp}
                        onComplete={() => setCompleting(true)}
                      />
                    )}
                    {can("followups.add") && (
                      <Button size="sm" variant="ghost" onClick={() => setAction("follow_up")}>
                        Reschedule
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">No follow-up scheduled.</p>
              )}
            </Section>
          )}

          {lead && (
            <Section title="Notes">
              <LeadNotes lead={lead} heading={false} />
            </Section>
          )}
        </div>
      </div>

      <OrganizationFormDialog open={editing} onClose={() => setEditing(false)} lead={org} />
      <ContactDialog
        leadId={numId}
        open={contactDialog != null}
        contact={contactDialog?.contact}
        onClose={() => setContactDialog(null)}
      />
      <LeadActionDialogs
        action={action}
        lead={targetOf(org)}
        onClose={() => setAction(null)}
        onDeleted={() => navigate("/leads")}
      />
      <EmailComposer
        open={mailTo != null}
        leads={[{ id: org.id, name, email: org.email, choices }]}
        onClose={() => setMailTo(null)}
      />
      <CompleteFollowUpDialog
        open={completing && nextFollowUp != null}
        onClose={() => setCompleting(false)}
        target={
          nextFollowUp
            ? {
                leadApiId: numId,
                followupId: Number(nextFollowUp.id.replace(/\D/g, "")),
                leadName: name,
                purpose: nextFollowUp.purpose,
                time: splitFollowUp(nextFollowUp.dueAt).time,
                isConverted: false,
                statusId: org.status,
                courseId: null,
              }
            : null
        }
      />
      <AlertDialog open={removing != null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => removing && removeContact.mutate(removing.id)}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
