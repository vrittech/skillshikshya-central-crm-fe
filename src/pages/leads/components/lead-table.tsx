import {
  Copy,
  GraduationCap,
  MessageCircle,
  MoreHorizontal,
  NotebookPen,
  PencilLine,
  Phone,
  PhoneCall,
  Skull,
  Trash2,
  Undo2,
  Wallet,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CopyText } from "@/components/copy-text";
import { OriginBadge } from "@/components/origin-badge";
import { JoinBadge } from "@/components/join-badge";
import { SourceIcon } from "@/components/source-icon";
import { RowPresence } from "@/components/live/presence";
import { useAssignLead, useBringBack } from "@/hooks/use-leads";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useChangeLeadStatus } from "@/hooks/use-lead-status-change";
import { useCounselors } from "@/hooks/use-users";
import { formatDate, formatDateTime, formatDue, formatPhone, formatTime, isDueToday, isOverdue, relativeToToday, timeAgo } from "@/lib/leads-format";
import { phoneMatchesSearch, telHref, whatsappHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { LeadListItem, LeadTab } from "@/types/leads";
import type { ApiLeadAction } from "@/types/leads-api";
import type { ActivityView } from "./activity-view";
import type { LeadAction } from "./lead-action-dialogs";
import { StatusBadge, TagBadges } from "./lead-badges";

export type { LeadTab } from "@/types/leads";

interface Props {
  leads: LeadListItem[];
  /** The search typed: a lead found by its secondary phone shows that number. */
  search?: string;
  /** New: leads nobody has answered yet. Responded: the rest. */
  tab: LeadTab;
  /** The open action tab's action (Settings › Actions). */
  action?: ApiLeadAction | null;
  selected: Set<string>;
  /** The lead open in the side panel. */
  openId?: string | null;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onOpen: (id: string) => void;
  onAction: (action: LeadAction, id: string) => void;
  /** Show the Last activity column (Responded, or sorted by last activity). */
  showActivity: boolean;
  /** Responded: what the Last activity column shows, and the list's sort. */
  view: ActivityView;
  onView: (view: ActivityView) => void;
  can: {
    edit: boolean;
    delete: boolean;
    assign: boolean;
    logActivity: boolean;
    /** Make a lead a student (or confirm its pending enrollment). */
    convert: boolean;
    /** Record a payment for a student. */
    pay: boolean;
  };
}

const EMPTY: Record<"new" | "responded" | "dead", string> = {
  new: "No new leads",
  responded: "No responded leads",
  dead: "No dead leads",
};

/** The lead's secondary phone when the search found it there, not in the phone. */
function secondaryFound(lead: LeadListItem, search?: string): string | null {
  const second = lead.secondaryPhone;
  if (!search || !second) return null;
  return phoneMatchesSearch(second, search) && !phoneMatchesSearch(lead.primaryPhone, search) ? second : null;
}

function SecondaryFound({ phone }: { phone: string }) {
  return (
    <div className="mt-1 flex items-center gap-1.5 text-sm" onClick={(e) => e.stopPropagation()}>
      <Badge variant="warning">Secondary phone</Badge>
      <CopyText text={phone} display={formatPhone(phone)} label="Secondary phone" />
    </div>
  );
}

function copyPhone(phone: string) {
  void navigator.clipboard.writeText(phone).then(
    () => toast.success("Phone copied"),
    () => toast.error("Could not copy"),
  );
}

/** When a new lead came in: the date, with the time below. */
function Arrived({ at }: { at: string }) {
  return (
    <div title={formatDateTime(at)}>
      <p className="text-sm tabular-nums">{formatDate(at)}</p>
      <p className="text-muted-foreground text-xs tabular-nums">{formatTime(at)}</p>
    </div>
  );
}

const ago = (at: string) => (timeAgo(at) === "just now" ? "just now" : `${timeAgo(at)} ago`);

/** Column header: Last activity, by call or by other changes. */
function LastActivityHead({ view, onView }: { view: ActivityView; onView: (v: ActivityView) => void }) {
  return (
    <div className="flex flex-col items-start gap-1 py-1.5">
      <span>Last activity</span>
      <div className="bg-muted inline-flex rounded-full p-0.5">
        {(["call", "other"] as const).map((v) => (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => onView(v)}
            className={cn(
              "cursor-pointer rounded-full px-2 py-0.5 text-xs font-medium transition-colors",
              view === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {v === "call" ? "Call" : "Other"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The newer of two times (ISO strings), or the one there is. */
function newer(a?: string, b?: string) {
  if (!a || !b) return a ?? b;
  return new Date(a) >= new Date(b) ? a : b;
}

/** When the last call was made, when anything else last changed on the lead, or ("any") whichever is newer. */
function LastActivity({ lead, view }: { lead: LeadListItem; view: ActivityView | "any" }) {
  const at =
    view === "call"
      ? lead.lastCallAt
      : view === "other"
        ? lead.lastActivityAt
        : newer(lead.lastCallAt, lead.lastActivityAt);
  if (!at) {
    return <span className="text-muted-foreground text-sm">{view === "call" ? "No call made" : "No activity"}</span>;
  }
  return (
    <div title={formatDateTime(at)}>
      <p className="text-sm">{ago(at)}</p>
      <p className="text-muted-foreground text-xs tabular-nums">{formatDateTime(at)}</p>
    </div>
  );
}

/** A hex colour as text, with a light background of the same colour. */
function tint(hex?: string): React.CSSProperties | undefined {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return undefined;
  return { color: hex, backgroundColor: `${hex}1f` };
}

/** Change the lead's status right in the row. */
function StatusPicker({
  lead,
  options,
}: {
  lead: LeadListItem;
  options: { value: string; label: string; color?: string }[];
}) {
  const change = useChangeLeadStatus();
  const current = lead.statusId != null ? String(lead.statusId) : "";
  const list =
    current && !options.some((o) => o.value === current)
      ? [...options, { value: current, label: lead.statusName ?? "Current", color: lead.statusColor }]
      : options;
  return (
    <Select
      value={current}
      disabled={change.isPending || lead.apiId == null}
      onValueChange={(v) => {
        if (v === current || lead.apiId == null) return;
        change.mutate({ id: lead.apiId, statusId: Number(v) });
      }}
    >
      <SelectTrigger
        aria-label="Status"
        style={tint(lead.statusColor)}
        className={cn(
          "h-8 w-fit max-w-32 min-w-24 gap-1.5 rounded-full border-transparent px-3 text-xs font-medium shadow-none [&>span]:truncate",
          !tint(lead.statusColor) && "bg-muted text-muted-foreground",
          "[&_svg]:text-current [&_svg]:opacity-60",
        )}
      >
        <SelectValue placeholder="Set status" />
      </SelectTrigger>
      <SelectContent>
        {list.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            <span className="size-2 rounded-full" style={{ backgroundColor: o.color ?? "#64748b" }} />
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const UNASSIGNED = "none";

/** Pick, change or clear the lead's counselor right in the row. */
function CounselorPicker({
  lead,
  options,
}: {
  lead: LeadListItem;
  options: { value: string; label: string }[];
}) {
  const assign = useAssignLead();
  const current = lead.assignedTo ?? UNASSIGNED;
  // The current owner may not be a counselor (a manager, say): keep them in the list.
  const list =
    current !== UNASSIGNED && !options.some((o) => o.value === current)
      ? [...options, { value: current, label: lead.assignedToName ?? "Current" }]
      : options;
  return (
    <Select
      value={current}
      disabled={assign.isPending || lead.apiId == null}
      onValueChange={(v) => {
        if (v === current || lead.apiId == null) return;
        assign.mutate({ id: lead.apiId, counselorId: v === UNASSIGNED ? null : Number(v) });
      }}
    >
      <SelectTrigger
        aria-label="Counselor"
        className={cn(
          "hover:border-input hover:bg-background h-8 w-[7.5rem] border-transparent bg-transparent px-2 shadow-none dark:bg-transparent",
          current === UNASSIGNED && "text-muted-foreground",
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={UNASSIGNED} className="text-muted-foreground">
          Unassigned
        </SelectItem>
        {list.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function NextFollowUp({ at, done }: { at?: string; done: boolean }) {
  if (!at || done) return <span className="text-muted-foreground text-sm">—</span>;
  const overdue = isOverdue(at) && !isDueToday(at);
  return (
    <span
      title={formatDue(at)}
      className={cn(
        "text-sm",
        overdue ? "text-destructive font-medium" : isDueToday(at) ? "font-medium text-amber-600" : "text-foreground",
      )}
    >
      {overdue ? "Overdue" : isDueToday(at) ? "Today" : relativeToToday(at)}
    </span>
  );
}

/**
 * A lead in Dead leads, Not interested or Interested in next batch: name,
 * source, contact, when it came in, and why it is dead or when it was moved.
 */
function AsideRow({
  lead,
  selected,
  open,
  canBringBack,
  showActivity,
  search,
  onToggle,
  onOpen,
}: {
  lead: LeadListItem;
  search?: string;
  selected: boolean;
  open: boolean;
  canBringBack: boolean;
  showActivity: boolean;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const bringBack = useBringBack();
  const phone = lead.primaryPhone;
  const found = secondaryFound(lead, search);
  return (
    <TableRow
      onClick={() => onOpen(lead.id)}
      data-live-lead={lead.id}
      data-state={open ? "selected" : undefined}
      className={cn("group cursor-pointer [&>td]:py-4", (selected || open) && "bg-brand-fixed-dim/10")}
    >
      <TableCell onClick={(e) => e.stopPropagation()}>
        <Checkbox checked={selected} onCheckedChange={() => onToggle(lead.id)} aria-label={`Select ${lead.fullName}`} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <div className="max-w-[15rem] min-w-[9rem]">
          {lead.name && (
            <p className="text-base leading-6 font-semibold">
              {lead.name}
              <RowPresence leadId={lead.id} className="ml-1.5" />
            </p>
          )}
          {lead.username && <CopyText text={lead.username} label="Username" className="text-muted-foreground max-w-full text-sm" />}
          {!!lead.tags?.length && (
            <div className="mt-1 flex flex-wrap gap-1">
              <TagBadges tags={lead.tags} className="px-2 py-0 text-[11px]" />
            </div>
          )}
        </div>
      </TableCell>
      <TableCell>
        {lead.sourceName ? (
          <span className="inline-flex items-center gap-1.5 text-sm">
            <SourceIcon name={lead.sourceName} campaign={lead.campaign} className="size-4" />
            {lead.sourceName}
          </span>
        ) : (
          <span className="text-muted-foreground text-sm">—</span>
        )}
      </TableCell>
      <TableCell onClick={(e) => e.stopPropagation()}>
        {phone ? (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Copy phone"
              onClick={() => copyPhone(phone)}
              className="hover:text-foreground mr-1 inline-flex cursor-pointer items-center gap-1 text-sm"
            >
              {formatPhone(phone)}
              <Copy className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
            </button>
            <Button variant="ghost" size="icon" className="size-8" title="Call" asChild>
              <a href={telHref(phone)} aria-label="Call">
                <Phone />
              </a>
            </Button>
            <Button variant="ghost" size="icon" className="size-8" title="WhatsApp" asChild>
              <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
                <MessageCircle />
              </a>
            </Button>
          </div>
        ) : (
          <span className="text-muted-foreground text-sm">{lead.email ?? "—"}</span>
        )}
        {found && <SecondaryFound phone={found} />}
        {lead.joinType && lead.joinType !== "normal" && (
          <div className="mt-1 flex max-w-[16rem] min-w-0 items-center gap-1.5">
            <JoinBadge joinType={lead.joinType} />
            {lead.joinType === "otj" && lead.otjPartnerName && (
              <span className="text-muted-foreground truncate text-xs" title={`${lead.otjPartnerName} · ${lead.otjBatchName ?? ""}`}>
                {lead.otjPartnerName}
                {lead.otjBatchName ? ` · ${lead.otjBatchName}` : ""}
              </span>
            )}
          </div>
        )}
      </TableCell>
      <TableCell>
        <Arrived at={lead.createdAt} />
      </TableCell>
      {showActivity && (
        <TableCell>
          <LastActivity lead={lead} view="any" />
        </TableCell>
      )}
      <TableCell className="whitespace-normal">
        {lead.deadAt ? (
          <>
            <p className="line-clamp-2 max-w-[14rem] text-sm" title={lead.deadReason}>
              {lead.deadReason ?? "—"}
            </p>
            <p className="text-muted-foreground text-xs">{ago(lead.deadAt)}</p>
          </>
        ) : (
          <>
            <p className="text-sm">{lead.parkedAt ? ago(lead.parkedAt) : "—"}</p>
            {lead.parkedByName && <p className="text-muted-foreground text-xs">{lead.parkedByName}</p>}
          </>
        )}
      </TableCell>
      <TableCell onClick={(e) => e.stopPropagation()}>
        {canBringBack && lead.apiId != null && (
          <Button
            size="sm"
            variant="outline"
            loading={bringBack.isPending}
            onClick={() => bringBack.mutate(lead.apiId as number)}
          >
            <Undo2 /> Bring back
          </Button>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Leads with Call, WhatsApp, Log call and Convert or Payment on every row. A click opens the side panel. */
export function LeadTable({
  leads,
  search,
  tab,
  action,
  selected,
  openId,
  onToggle,
  onToggleAll,
  onOpen,
  onAction,
  can,
  showActivity,
  view,
  onView,
}: Props) {
  const navigate = useNavigate();
  const allSelected = leads.length > 0 && leads.every((l) => selected.has(l.id));
  // Off New and Responded until brought back.
  const aside = tab === "dead" || action?.kind === "not_interested" || action?.kind === "next_batch";
  const columns = (aside ? 7 : 6) + (showActivity ? 1 : 0);
  const counselorsQ = useCounselors("", can.assign);
  const counselorOptions = useMemo(
    () => (counselorsQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name })),
    [counselorsQ.data],
  );
  const statusesQ = useLeadStatuses(can.edit);
  const statusOptions = useMemo(
    () =>
      (statusesQ.data?.results ?? [])
        .filter((st) => st.is_active)
        .map((st) => ({ value: String(st.id), label: st.name, color: st.color })),
    [statusesQ.data],
  );
  return (
    <div className="overflow-x-auto">
      <Table className="[&_td]:px-3 [&_th]:px-3">
        <TableHeader>
          <TableRow>
            <TableHead className="w-10">
              <Checkbox checked={allSelected} onCheckedChange={onToggleAll} aria-label="Select all" />
            </TableHead>
            {aside ? (
              <>
                <TableHead>Name</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Arrived</TableHead>
                {showActivity && <TableHead>Last activity</TableHead>}
                <TableHead>{tab === "dead" ? "Reason" : "Moved"}</TableHead>
              </>
            ) : (
              <>
                <TableHead>Lead</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Counselor</TableHead>
                {showActivity && (
                  <TableHead>
                    {tab === "responded" ? <LastActivityHead view={view} onView={onView} /> : "Last activity"}
                  </TableHead>
                )}
                <TableHead>{tab === "new" ? "Arrived" : "Next follow-up"}</TableHead>
              </>
            )}
            <TableHead className="w-0" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.length === 0 && (
            <TableRow>
              <TableCell colSpan={columns} className="py-16 text-center">
                <p className="font-headline text-base font-semibold">
                  {action ? `No leads marked ${action.name}` : EMPTY[tab as keyof typeof EMPTY]}
                </p>
              </TableCell>
            </TableRow>
          )}
          {aside &&
            leads.map((lead) => (
              <AsideRow
                key={lead.id}
                lead={lead}
                selected={selected.has(lead.id)}
                open={openId === lead.id}
                canBringBack={can.edit}
                showActivity={showActivity}
                search={search}
                onToggle={onToggle}
                onOpen={onOpen}
              />
            ))}
          {!aside && leads.map((lead) => {
            const followUpDone = lead.status === "enrolled" || !!lead.isConverted;
            const overdue = !!lead.nextFollowUpAt && isOverdue(lead.nextFollowUpAt) && !followUpDone;
            const isSelected = selected.has(lead.id);
            const phone = lead.primaryPhone;
            const found = secondaryFound(lead, search);
            const badged = lead.origin === "walk_in" || lead.origin === "counseling";
            return (
              <TableRow
                key={lead.id}
                onClick={() => onOpen(lead.id)}
                data-live-lead={lead.id}
                data-state={openId === lead.id ? "selected" : undefined}
                className={cn(
                  "group cursor-pointer border-l-2 border-l-transparent [&>td]:py-4",
                  (isSelected || openId === lead.id) && "bg-brand-fixed-dim/10",
                  tab === "responded" && overdue && "border-l-destructive",
                  lead.priority === "hot" && !overdue && "border-l-orange-400",
                )}
              >
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => onToggle(lead.id)}
                    aria-label={`Select ${lead.fullName}`}
                  />
                </TableCell>

                <TableCell className="whitespace-normal">
                  <div className="max-w-[15rem] min-w-[9rem]">
                    {(lead.name || badged) && (
                      <p className="text-base leading-6 font-semibold">
                        {lead.name}
                        {badged && (
                          <OriginBadge origin={lead.origin} className={cn("align-[2px]", lead.name && "ml-1.5")} />
                        )}
                        <RowPresence leadId={lead.id} className="ml-1.5" />
                      </p>
                    )}
                    <div
                      className={cn(
                        "text-muted-foreground flex items-center gap-1.5 text-sm",
                        (lead.name || badged) && "mt-1",
                      )}
                    >
                      {lead.manual ? (
                        <span
                          role="img"
                          aria-label={["Added by hand", lead.sourceName].filter(Boolean).join(" · ")}
                          title={["Added by hand", lead.sourceName].filter(Boolean).join(" · ")}
                          className="inline-flex shrink-0"
                        >
                          <NotebookPen className="text-muted-foreground size-4" />
                        </span>
                      ) : (
                        <SourceIcon name={lead.sourceName} campaign={lead.campaign} className="size-4" />
                      )}
                      {phone ? (
                        <button
                          type="button"
                          title="Copy phone"
                          onClick={(e) => {
                            e.stopPropagation();
                            copyPhone(phone);
                          }}
                          className="hover:text-foreground inline-flex cursor-pointer items-center gap-1"
                        >
                          {formatPhone(phone)}
                          <Copy className="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
                        </button>
                      ) : (
                        !lead.sourceName && !lead.username && <span>—</span>
                      )}
                      {lead.username && (
                        <>
                          {phone && <span>·</span>}
                          <CopyText text={lead.username} label="Username" />
                        </>
                      )}
                    </div>
                    {found && <SecondaryFound phone={found} />}
                    {lead.primaryCourse && (
                      <p className="mt-0.5 line-clamp-1 text-sm" title={[lead.primaryCourse, lead.campaign].filter(Boolean).join(" · ")}>
                        {lead.primaryCourse}
                      </p>
                    )}
                    {lead.actionName && !action && (
                      <Badge variant="outline" className="mt-1">
                        {lead.actionName}
                      </Badge>
                    )}
                    {!!lead.tags?.length && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        <TagBadges tags={lead.tags} className="px-2 py-0 text-[11px]" />
                      </div>
                    )}
                  </div>
                </TableCell>

                {can.edit ? (
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <StatusPicker lead={lead} options={statusOptions} />
                  </TableCell>
                ) : (
                  <TableCell>
                    {lead.statusName ? (
                      <StatusBadge name={lead.statusName} color={lead.statusColor} className="whitespace-nowrap" />
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                  </TableCell>
                )}


                {can.assign ? (
                  <TableCell onClick={(e) => e.stopPropagation()} className="py-1">
                    <CounselorPicker lead={lead} options={counselorOptions} />
                  </TableCell>
                ) : (
                  <TableCell>
                    {lead.assignedToName ? (
                      <span className="text-sm">{lead.assignedToName}</span>
                    ) : (
                      <span className="text-muted-foreground text-sm">Unassigned</span>
                    )}
                  </TableCell>
                )}

                {showActivity && (
                  <TableCell>
                    <LastActivity lead={lead} view={tab === "responded" ? view : "any"} />
                  </TableCell>
                )}
                <TableCell>
                  {tab === "new" ? (
                    <Arrived at={lead.createdAt} />
                  ) : (
                    <NextFollowUp at={lead.nextFollowUpAt} done={followUpDone} />
                  )}
                </TableCell>

                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-0.5">
                    {phone && (
                      <>
                        <Button variant="ghost" size="icon" className="size-8" title="Call" asChild>
                          <a href={telHref(phone)} aria-label="Call">
                            <Phone />
                          </a>
                        </Button>
                        <Button variant="ghost" size="icon" className="size-8" title="WhatsApp" asChild>
                          <a href={whatsappHref(phone)} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
                            <MessageCircle />
                          </a>
                        </Button>
                      </>
                    )}
                    {can.logActivity && (
                      <Button aria-keyshortcuts="C" size="sm" variant="outline" title="Log call" onClick={() => onAction("log_call", lead.id)}>
                        <PhoneCall /> <span className="hidden 2xl:inline">Log call</span>
                      </Button>
                    )}
                    {lead.isConverted
                      ? can.pay && (
                          <Button aria-keyshortcuts="P"
                            size="sm"
                            variant="outline"
                            onClick={() => onAction("payment", lead.id)}
                          >
                            <Wallet /> Record payment
                          </Button>
                        )
                      : can.convert && (
                          <Button aria-keyshortcuts="S"
                            size="sm"
                            variant="outline"
                            className="border-brand-container/40 text-brand-container hover:text-brand-container"
                            onClick={() => onAction("convert", lead.id)}
                          >
                            <GraduationCap /> Convert to student
                          </Button>
                        )}
                    {(can.edit || can.delete) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8 rounded-full" aria-label="More">
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          {can.edit && (
                            <DropdownMenuItem onSelect={() => navigate(`/leads/${lead.id}/edit`)}>
                              <PencilLine /> Edit
                            </DropdownMenuItem>
                          )}
                          {can.edit && !lead.isConverted && (
                            <DropdownMenuItem onSelect={() => onAction("mark_dead", lead.id)}>
                              <Skull /> Move to Dead leads
                            </DropdownMenuItem>
                          )}
                          {can.edit && can.delete && <DropdownMenuSeparator />}
                          {can.delete && (
                            <DropdownMenuItem variant="destructive" onSelect={() => onAction("delete", lead.id)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
