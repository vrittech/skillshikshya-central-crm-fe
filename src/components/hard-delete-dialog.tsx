import { AlertTriangle, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export interface DeleteCount {
  label: string;
  value: number;
}

/**
 * A permanent delete: a red warning of what goes, the counts (from a
 * delete-check), and, when real records go, the name typed to confirm.
 * With `askReason` a reason is required too.
 */
export function HardDeleteDialog({
  open,
  onClose,
  title,
  subtitle,
  warning,
  counts,
  countsLoading = false,
  countsError,
  notes,
  confirmName,
  askReason = false,
  confirmLabel = "Delete",
  pending = false,
  ready = true,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  /** What will be deleted, in the red box. */
  warning: ReactNode;
  counts?: DeleteCount[];
  countsLoading?: boolean;
  countsError?: string | null;
  /** Smaller lines under the counts, e.g. who stays. */
  notes?: ReactNode[];
  /** Typed to confirm. Asked only when a count is above 0, or when there are no counts. */
  confirmName?: string;
  askReason?: boolean;
  confirmLabel?: string;
  pending?: boolean;
  /** False while what is needed to delete (e.g. the counts) is still loading. */
  ready?: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open) {
      setTyped("");
      setReason("");
    }
  }, [open]);

  const hasRecords = counts ? counts.some((c) => c.value > 0) : true;
  const askName = !!confirmName && hasRecords;
  const nameOk = !askName || typed.trim().toLowerCase() === confirmName!.trim().toLowerCase();
  const reasonOk = !askReason || reason.trim().length > 0;
  const shownNotes = (notes ?? []).filter(Boolean);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="max-w-md gap-0 p-0">
        <DialogHeader className="flex-row items-start gap-3 space-y-0 p-6 pb-4 text-left">
          <span className="bg-destructive/10 text-destructive grid size-10 shrink-0 place-items-center rounded-full">
            <Trash2 className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <DialogTitle className="leading-snug break-words">{title}</DialogTitle>
            <DialogDescription>
              {subtitle}
              {subtitle ? " · " : ""}This can&apos;t be undone.
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="grid gap-4 px-6 pb-6">
          <div className="border-destructive/30 bg-destructive/5 flex gap-2.5 rounded-lg border p-3 text-sm">
            <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
            <div>{warning}</div>
          </div>

          {countsLoading ? (
            <Skeleton className="h-28 w-full rounded-lg" />
          ) : countsError ? (
            <p className="text-destructive text-sm">{countsError}</p>
          ) : counts ? (
            <dl
              className={cn(
                "bg-border grid gap-px overflow-hidden rounded-lg border",
                counts.length > 4 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2 sm:grid-cols-3",
              )}
            >
              {counts.map((c) => (
                <div key={c.label} className="bg-background px-3 py-2">
                  <dt className="text-muted-foreground truncate text-xs">{c.label}</dt>
                  <dd
                    className={cn(
                      "text-lg font-semibold tabular-nums",
                      c.value > 0 ? "text-foreground" : "text-muted-foreground/60",
                    )}
                  >
                    {c.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {shownNotes.length > 0 && (
            <ul className="text-muted-foreground grid gap-1 text-xs">
              {shownNotes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          )}

          {askReason && (
            <div className="grid gap-2">
              <Label htmlFor="hard-delete-reason" required>
                Reason
              </Label>
              <Textarea
                id="hard-delete-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why it is deleted"
              />
            </div>
          )}

          {askName && (
            <div className="grid gap-2">
              <Label htmlFor="hard-delete-name">
                Type <span className="text-foreground font-semibold">{confirmName}</span> to confirm
              </Label>
              <Input
                id="hard-delete-name"
                autoComplete="off"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={confirmName}
              />
            </div>
          )}
        </div>

        <DialogFooter className="bg-muted/40 border-t px-6 py-4">
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={pending}
            disabled={!ready || !nameOk || !reasonOk || pending}
            onClick={() => onConfirm(reason.trim())}
          >
            <Trash2 /> {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
