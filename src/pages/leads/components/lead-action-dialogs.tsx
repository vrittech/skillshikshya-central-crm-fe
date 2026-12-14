import { useEffect, useState } from "react";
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
import { Button } from "@/components/ui/button";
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
import { useAssignLead, useDeleteLead } from "@/hooks/use-leads";
import { useCounselors } from "@/hooks/use-users";
import { ScheduleFollowUpDialog } from "@/pages/follow-ups/schedule-follow-up-dialog";
import { EmailComposer } from "./email-composer";
import { EnrollDialog } from "./enroll-dialog";
import { PaymentDialog } from "./enrollment-dialogs";
import { LogCallDialog } from "./log-call-dialog";
import { MarkDeadDialog } from "./mark-dead-dialog";
import { TransferDialog } from "./transfer-dialog";

export type LeadAction =
  | "log_call"
  | "follow_up"
  | "assign"
  | "convert"
  | "payment"
  | "delete"
  | "mark_dead"
  | "email"
  | "transfer"
  | null;

/** Minimal shape the dialogs need — satisfied by both Lead and LeadListItem. */
export interface LeadActionTarget {
  fullName: string;
  assignedTo: string | null;
  assignedToName?: string;
  /** Numeric backend id — required to persist actions on the live path. */
  apiId?: number;
  primaryPhone?: string;
  secondaryPhone?: string | null;
  email?: string;
  isConverted?: boolean;
  primaryCourseId?: number | string | null;
}

interface Props {
  action: LeadAction;
  lead: LeadActionTarget | null;
  onClose: () => void;
  /** After the lead went to the recycle bin. */
  onDeleted?: (apiId: number) => void;
  /** After the lead moved to another workspace. */
  onMoved?: (apiId: number) => void;
}

/** The lead quick actions: log a call, follow-up, email, assign, convert, payment, mark dead and delete. */
export function LeadActionDialogs({ action, lead, onClose, onDeleted, onMoved }: Props) {
  const name = lead?.fullName ?? "lead";
  const assignLead = useAssignLead();
  const deleteLead = useDeleteLead();
  const counselorsQ = useCounselors("", action != null);
  const [assignTo, setAssignTo] = useState("");

  // Pre-select the current owner when the Assign dialog opens.
  useEffect(() => {
    if (action === "assign") setAssignTo(lead?.assignedTo ?? "");
  }, [action, lead?.assignedTo]);

  // Counselors (Counselor role) the lead can be given to.
  const counselorOptions = (counselorsQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));

  const courseId = lead?.primaryCourseId != null && lead.primaryCourseId !== "" ? Number(lead.primaryCourseId) : null;

  return (
    <>
      <LogCallDialog open={action === "log_call"} onClose={onClose} lead={lead} />
      <MarkDeadDialog open={action === "mark_dead"} onClose={onClose} lead={lead} />
      <TransferDialog
        open={action === "transfer" && lead?.apiId != null}
        leads={lead?.apiId != null ? [{ id: lead.apiId, name: lead.fullName }] : []}
        onClose={onClose}
        onMoved={(ids) => ids.forEach((id) => onMoved?.(id))}
      />
      <EmailComposer
        open={action === "email"}
        onClose={onClose}
        leads={lead?.apiId != null ? [{ id: lead.apiId, name: lead.fullName, email: lead.email }] : []}
      />

      <AlertDialog open={action === "delete"} onOpenChange={(o) => !o && onClose()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The lead moves to the recycle bin, where it can be restored.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLead.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={deleteLead.isPending}
              onClick={(e) => {
                e.preventDefault();
                const id = lead?.apiId;
                if (id == null) return;
                deleteLead.mutate(id, {
                  onSuccess: () => {
                    onDeleted?.(id);
                    onClose();
                  },
                });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ScheduleFollowUpDialog
        open={action === "follow_up"}
        onClose={onClose}
        leadApiId={lead?.apiId}
        leadName={lead?.fullName}
        defaultAssignee={lead?.assignedTo}
        defaultAssigneeName={lead?.assignedToName}
      />

      {/* Assign */}
      <Dialog open={action === "assign"} onOpenChange={(o) => !o && onClose()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assign lead — {name}</DialogTitle>
            <DialogDescription>
              Currently{" "}
              {lead?.assignedTo
                ? `assigned to ${lead.assignedToName ?? "Not yet assigned"}`
                : "in the unassigned pool"}
              .
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid gap-2">
              <Label required>Counselor</Label>
              <Select value={assignTo || undefined} onValueChange={setAssignTo}>
                <SelectTrigger>
                  <SelectValue placeholder={counselorsQ.isFetching ? "Loading counselors…" : "Select counselor"} />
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={assignLead.isPending}>
              Cancel
            </Button>
            <Button loading={assignLead.isPending}
              variant="brand"
              disabled={assignLead.isPending}
              onClick={() => {
                if (lead?.apiId == null) return;
                if (!assignTo) {
                  toast.error("Select a counselor.");
                  return;
                }
                assignLead.mutate(
                  { id: lead.apiId, counselorId: Number(assignTo) },
                  { onSuccess: () => onClose() },
                );
              }}
            >
              Assign
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EnrollDialog
        open={action === "convert"}
        onClose={onClose}
        leadId={lead?.apiId}
        leadName={lead?.fullName}
        primaryCourseId={courseId}
        converted={!!lead?.isConverted}
        usePending
      />
      <PaymentDialog
        open={action === "payment"}
        onClose={onClose}
        leadId={lead?.apiId}
        leadName={lead?.fullName}
        primaryCourseId={courseId}
        converted={!!lead?.isConverted}
      />
    </>
  );
}
