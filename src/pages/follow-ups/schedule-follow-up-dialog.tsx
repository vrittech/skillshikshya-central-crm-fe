import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChipPicker } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import { formatDateToNepalIso, followUpIso, morningOf } from "@/lib/leads-format";
import { FOLLOW_UP_PURPOSES } from "@/lib/quick-times";
import { FollowUpWhenFields, SuggestionChips } from "@/pages/leads/components/call-form-fields";
import { useAddFollowup } from "@/hooks/use-leads";
import { useLeadOptions } from "@/hooks/use-lead-options";
import { useCounselors } from "@/hooks/use-users";

interface FollowUpForm {
  date: string;
  time: string;
  assignedTo: string;
  purpose: string;
  reminder: "30m" | "1h" | "1d";
}

const EMPTY_FU: FollowUpForm = { date: "", time: "", assignedTo: "", purpose: "", reminder: "1h" };

const REMINDERS: { value: FollowUpForm["reminder"]; label: string }[] = [
  { value: "30m", label: "30 min before" },
  { value: "1h", label: "1 hour before" },
  { value: "1d", label: "1 day before" },
];

const REMINDER_OFFSETS_MS: Record<FollowUpForm["reminder"], number> = {
  "30m": 30 * 60_000,
  "1h": 60 * 60_000,
  "1d": 24 * 60 * 60_000,
};

/**
 * Schedule a follow-up for a lead — used by the global /follow-ups page.
 * With `allowLeadPick` and no preset `leadApiId`, a lead search combobox is
 * shown inline so the target is chosen in the same dialog. Same payload as
 * the lead-detail quick action.
 */
export function ScheduleFollowUpDialog({
  open,
  onClose,
  leadApiId,
  leadName,
  defaultAssignee,
  defaultAssigneeName,
  allowLeadPick = false,
}: {
  open: boolean;
  onClose: () => void;
  leadApiId?: number;
  leadName?: string;
  /** Who gets it unless changed (the lead's counselor); else the current user. */
  defaultAssignee?: string | null;
  defaultAssigneeName?: string;
  /** Inline lead picker when opened without a preset lead (global flow). */
  allowLeadPick?: boolean;
}) {
  const { user } = useAuth();
  const needsLead = allowLeadPick && leadApiId == null;
  const [pickedLeadId, setPickedLeadId] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const effectiveLeadId = leadApiId ?? (pickedLeadId ? Number(pickedLeadId) : undefined);
  const leadOptionsQ = useLeadOptions(open && needsLead ? leadSearch : "");
  const effectiveLeadName =
    leadName ?? leadOptionsQ.options.find((o) => o.value === pickedLeadId)?.label.split(" · ")[0];
  const addFollowup = useAddFollowup(effectiveLeadId);
  const counselorsQ = useCounselors("", open);
  const [fu, setFu] = useState<FollowUpForm>(EMPTY_FU);

  useEffect(() => {
    if (!open) return;
    setPickedLeadId("");
    setLeadSearch("");
    setFu(EMPTY_FU);
  }, [open]);

  const setF = <K extends keyof FollowUpForm>(k: K, v: FollowUpForm[K]) =>
    setFu((f) => ({ ...f, [k]: v }));

  // Counselors, plus the lead's own counselor and the current user when they are not one.
  const counselorOptions = (counselorsQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  const extra = [
    defaultAssignee && defaultAssigneeName ? { value: defaultAssignee, label: defaultAssigneeName } : null,
    user?.id != null ? { value: String(user.id), label: `${user.name ?? "Me"} (me)` } : null,
  ];
  for (const o of extra) {
    if (o && !counselorOptions.some((c) => c.value === o.value)) counselorOptions.push(o);
  }
  const fuAssigned = fu.assignedTo || defaultAssignee || (user?.id != null ? String(user.id) : "");

  function submit() {
    if (effectiveLeadId == null) {
      toast.error("Pick a lead first.");
      return;
    }
    if (!fu.date) {
      toast.error("Pick a date for the follow-up.");
      return;
    }
    const scheduledAt = followUpIso(fu.date, fu.time);
    addFollowup.mutate(
      {
        scheduled_at: scheduledAt,
        assigned_to: fuAssigned ? Number(fuAssigned) : null,
        purpose: fu.purpose.trim() || null,
        reminder_at: fu.time
          ? formatDateToNepalIso(new Date(new Date(scheduledAt).getTime() - REMINDER_OFFSETS_MS[fu.reminder]))
          : morningOf(fu.date),
        status: "pending",
      },
      { onSuccess: () => onClose() },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Schedule follow-up{effectiveLeadName ? ` — ${effectiveLeadName}` : ""}
          </DialogTitle>
          <DialogDescription>Set the next touchpoint and its purpose.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          {needsLead && (
            <div className="grid gap-2">
              <Label required>Lead</Label>
              <Combobox
                value={pickedLeadId}
                onChange={setPickedLeadId}
                onSearchChange={setLeadSearch}
                options={leadOptionsQ.options}
                loading={leadOptionsQ.isLoading && !!leadSearch}
                placeholder="Search leads by name or phone…"
                searchPlaceholder="Type to search…"
                emptyText="No leads match."
              />
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <FollowUpWhenFields
              required
              date={fu.date}
              time={fu.time}
              onDate={(v) => setF("date", v)}
              onTime={(v) => setF("time", v)}
            />
          </div>
          <div className="grid gap-2">
            <Label>Assigned to</Label>
            <Select value={fuAssigned} onValueChange={(v) => setF("assignedTo", v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select counselor" />
              </SelectTrigger>
              <SelectContent>
                {counselorOptions.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Purpose</Label>
            <Textarea
              rows={2}
              placeholder="e.g. Confirm preferred batch and share fee structure"
              value={fu.purpose}
              onChange={(e) => setF("purpose", e.target.value)}
            />
            <SuggestionChips options={FOLLOW_UP_PURPOSES} value={fu.purpose} onChange={(v) => setF("purpose", v)} />
          </div>
          {fu.time && (
            <div className="grid gap-2">
              <Label>Reminder</Label>
              <ChipPicker
                options={REMINDERS}
                value={fu.reminder}
                onChange={(v) => v && setF("reminder", v)}
              />
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={addFollowup.isPending}>
            Cancel
          </Button>
          <Button loading={addFollowup.isPending}
            variant="brand"
            onClick={submit}
            disabled={addFollowup.isPending || (needsLead && !effectiveLeadId)}
          >
            Schedule
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
