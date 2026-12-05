import { CalendarClock, CalendarPlus, CheckCircle2, ThumbsDown, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useRole } from "@/context/role";
import { useCompleteFollowup } from "@/hooks/use-followups";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { followUpIso, formatDateToNepalIso, morningOf } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { SuggestionChips } from "@/pages/leads/components/call-form-fields";
import type { ApiFollowup } from "@/types/leads-api";
import { type When, WhenPicker } from "./when-picker";

const HOUR = 60 * 60_000;
const HAPPENED = ["Talked", "Call not received", "Will visit office", "Needs time to decide", "Asked for fee details"];

/** The follow-up being completed and the lead it is for. */
export interface CompleteTarget {
  leadApiId: number;
  followupId: number;
  leadName: string;
  purpose?: string | null;
  /** The follow-up's time of day ("" for any time), kept for the next one. */
  time?: string;
  isConverted?: boolean;
  statusId?: number | null;
  courseId?: number | null;
}

/** What comes next. Not interested and Interested in next batch move the lead to that tab. */
type Next = "follow_up" | "not_interested" | "next_batch" | "done";

interface Choice {
  key: Next;
  label: string;
  icon: LucideIcon;
  tone: string;
}

const CHOICES: Choice[] = [
  { key: "follow_up", label: "Next follow-up", icon: CalendarPlus, tone: "text-brand" },
  { key: "not_interested", label: "Not interested", icon: ThumbsDown, tone: "text-destructive" },
  { key: "next_batch", label: "Interested in next batch", icon: CalendarClock, tone: "text-amber-600 dark:text-amber-400" },
  { key: "done", label: "Nothing more", icon: CheckCircle2, tone: "text-muted-foreground" },
];

const SAVE_LABEL: Record<Next, string> = {
  follow_up: "Complete and set next",
  not_interested: "Complete and move",
  next_batch: "Complete and move",
  done: "Complete",
};

/**
 * Complete a follow-up: what happened, the lead's status, and what comes
 * next — another follow-up, Not interested, Interested in next batch, or nothing.
 */
export function CompleteFollowUpDialog({
  open,
  onClose,
  target,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  target: CompleteTarget | null;
  /** After saving, with the new follow-up when one was set. */
  onDone?: (next: ApiFollowup | null) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        {target && (
          <CompleteForm
            key={target.followupId}
            target={target}
            onCancel={onClose}
            onSaved={(followup) => {
              onClose();
              onDone?.(followup);
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The dialog's fields; mounted on each open, so it starts empty. */
function CompleteForm({
  target,
  onCancel,
  onSaved,
}: {
  target: CompleteTarget;
  onCancel: () => void;
  onSaved: (followup: ApiFollowup | null) => void;
}) {
  const { can } = useRole();
  const complete = useCompleteFollowup();
  const statusesQ = useLeadStatuses(true);
  const [notes, setNotes] = useState("");
  // Starts on the lead's status; only a different one is sent.
  const [statusId, setStatusId] = useState(target.statusId != null ? String(target.statusId) : "");
  const [next, setNext] = useState<Next>(() => (can("followups.add") ? "follow_up" : "done"));
  const [when, setWhen] = useState<When | null>(null);
  const [purpose, setPurpose] = useState(target.purpose ?? "");

  const choices = CHOICES.filter((c) => {
    if (c.key === "follow_up") return can("followups.add");
    if (c.key === "not_interested" || c.key === "next_batch") return !target.isConverted && can("leads.edit");
    return true;
  });

  const statuses = (statusesQ.data?.results ?? []).filter((s) => s.is_active || String(s.id) === statusId);
  const status = statusId && Number(statusId) !== target.statusId ? Number(statusId) : null;
  const ready = next === "follow_up" ? !!when?.date : true;

  function save() {
    if (!ready) return;
    const at = next === "follow_up" && when ? followUpIso(when.date, when.time) : undefined;
    complete.mutate(
      {
        leadApiId: target.leadApiId,
        followupId: target.followupId,
        body: {
          next,
          notes: notes.trim(),
          status,
          ...(at &&
            when && {
              scheduled_at: at,
              reminder_at: when.time ? formatDateToNepalIso(new Date(new Date(at).getTime() - HOUR)) : morningOf(when.date),
              purpose: purpose.trim() || null,
            }),
        },
      },
      { onSuccess: (data) => onSaved(data.next_followup) },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Complete follow-up</DialogTitle>
        <DialogDescription className="truncate">
          {[target.leadName, target.purpose].filter(Boolean).join(" · ")}
        </DialogDescription>
      </DialogHeader>
      <form
        id="complete-follow-up"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="followup-happened">What happened?</Label>
          <SuggestionChips options={HAPPENED} value={notes} onChange={setNotes} />
          <Textarea
            id="followup-happened"
            rows={2}
            value={notes}
            placeholder="What happened?"
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {statuses.length > 0 && (
          <div className="grid gap-2">
            <Label>Status</Label>
            <Select value={statusId} onValueChange={setStatusId}>
              <SelectTrigger aria-label="Status" className="w-full">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    <span className="size-2 rounded-full" style={{ backgroundColor: s.color || "#64748b" }} />
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="grid gap-2">
          <Label>What next?</Label>
          <div role="radiogroup" aria-label="What next?" className="grid grid-cols-2 gap-2">
            {choices.map((c) => {
              const Icon = c.icon;
              const picked = next === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  onClick={() => setNext(c.key)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                    picked
                      ? "border-brand bg-brand/5 ring-brand/30 ring-2"
                      : "hover:bg-accent/60 hover:border-foreground/20",
                  )}
                >
                  <Icon className={cn("size-4 shrink-0", c.tone)} />
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        {next === "follow_up" && (
          <div className="grid gap-3 rounded-lg border p-3">
            <div className="grid gap-2">
              <Label>When</Label>
              <WhenPicker value={when} onChange={setWhen} time={target.time ?? ""} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="followup-next-purpose">Purpose</Label>
              <Input
                id="followup-next-purpose"
                value={purpose}
                placeholder="Purpose"
                onChange={(e) => setPurpose(e.target.value)}
              />
            </div>
          </div>
        )}

      </form>

      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          form="complete-follow-up"
          variant="brand"
          disabled={!ready}
          loading={complete.isPending}
        >
          {SAVE_LABEL[next]}
        </Button>
      </DialogFooter>
    </>
  );
}
