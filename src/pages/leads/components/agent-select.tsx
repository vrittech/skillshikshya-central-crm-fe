/**
 * The agent a sale counts for (Enrollment.sold_by): picked while pending or
 * at confirm; after confirm only Change agent moves it, with a reason.
 */
import { useEffect, useState } from "react";
import { ReasonDialog } from "@/components/reason-dialog";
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
import { useChangeAgent, useUpdateEnrollment } from "@/hooks/use-leads";
import { useAgentOptions } from "@/hooks/use-users";
import type { ApiEnrollment } from "@/types/leads-api";

/** Agent picker: active users, plus the agent set now. */
export function AgentSelect({
  id,
  value,
  onChange,
  current,
  enabled = true,
}: {
  id?: string;
  /** User id as a string, or "" for none. */
  value: string;
  onChange: (value: string) => void;
  /** The agent set now, kept in the list even if the user can't list users. */
  current?: { id: number; name: string } | null;
  enabled?: boolean;
}) {
  const users = useAgentOptions(enabled);
  const options = [...(users.data?.results ?? [])].map((u) => ({ id: u.id, name: u.name }));
  if (current && !options.some((o) => o.id === current.id)) options.unshift(current);
  options.sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Select counselor" />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.id} value={String(o.id)}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function currentAgent(e: ApiEnrollment) {
  return e.sold_by != null ? { id: e.sold_by, name: e.sold_by_name ?? "—" } : null;
}

/** Change the agent: a plain pick while pending, a pick with a reason after confirm. */
export function ChangeAgentDialog({
  leadId,
  enrollment,
  open,
  onClose,
}: {
  leadId: number;
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
}) {
  const [agent, setAgent] = useState("");
  const update = useUpdateEnrollment(leadId);
  const change = useChangeAgent(leadId);
  const isPending = enrollment.status === "pending";
  const changed = agent !== "" && agent !== String(enrollment.sold_by ?? "");

  useEffect(() => {
    if (open) setAgent(enrollment.sold_by != null ? String(enrollment.sold_by) : "");
  }, [open, enrollment.sold_by]);

  const picker = (
    <div className="grid gap-2">
      <Label htmlFor="sale-agent" required>
        Counselor
      </Label>
      <AgentSelect
        id="sale-agent"
        value={agent}
        onChange={setAgent}
        current={currentAgent(enrollment)}
        enabled={open}
      />
    </div>
  );

  if (!isPending) {
    return (
      <ReasonDialog
        open={open}
        onClose={onClose}
        title="Change counselor"
        description={enrollment.course_name ?? undefined}
        confirmLabel="Change counselor"
        pending={change.isPending}
        confirmDisabled={!changed}
        onConfirm={(reason) =>
          change.mutate({ id: enrollment.id, soldBy: Number(agent), reason }, { onSuccess: onClose })
        }
      >
        {picker}
      </ReasonDialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change counselor</DialogTitle>
          {enrollment.course_name && <DialogDescription>{enrollment.course_name}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-4 py-2">{picker}</div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button loading={update.isPending}
            variant="brand"
            disabled={!changed || update.isPending}
            onClick={() =>
              update.mutate(
                { id: enrollment.id, payload: { sold_by: Number(agent) } },
                { onSuccess: onClose },
              )
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
