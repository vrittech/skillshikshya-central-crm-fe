import { useEffect, useState } from "react";
import { Chip } from "@/components/chips";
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
import { useMarkDead } from "@/hooks/use-leads";
import { DEAD_REASONS as REASONS } from "@/lib/dead-reasons";


/** Move a lead to Dead leads: pick a reason chip or type one. */
export function MarkDeadDialog({
  open,
  onClose,
  lead,
}: {
  open: boolean;
  onClose: () => void;
  lead: { apiId?: number; fullName: string } | null;
}) {
  const markDead = useMarkDead();
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) setReason("");
  }, [open]);

  const text = reason.trim();
  function save() {
    if (!text || lead?.apiId == null) return;
    markDead.mutate({ id: lead.apiId, reason: text }, { onSuccess: onClose });
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Move to Dead leads</DialogTitle>
          <DialogDescription>{lead?.fullName}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Label htmlFor="dead-reason" required>
            Reason
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <Chip key={r} active={text === r} onClick={() => setReason(r)}>
                {r}
              </Chip>
            ))}
          </div>
          <Input
            id="dead-reason"
            value={reason}
            maxLength={255}
            placeholder="Reason"
            onChange={(e) => setReason(e.target.value)}
          />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={save} disabled={!text} loading={markDead.isPending}>
            Move
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
