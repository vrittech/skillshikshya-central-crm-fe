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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import {
  useChangeEmail,
  useDecideEmailChange,
  useEmailChanges,
} from "@/hooks/use-users";
import { formatDate } from "@/lib/leads-format";
import type { EmailChange, User } from "@/types";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Change a user's sign-in email, with a reason. With the right to approve
 * email changes it happens at once (the user is signed out everywhere);
 * otherwise it waits for someone with that right to approve it.
 */
export function ChangeEmailDialog({
  user,
  onClose,
}: {
  user: User | null;
  onClose: () => void;
}) {
  const { hasPerm } = useAuth();
  const canApprove = hasPerm("account.approve_emailchangerequest");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const change = useChangeEmail();

  useEffect(() => {
    if (user) {
      setEmail("");
      setReason("");
    }
  }, [user]);

  const emailOk = EMAIL.test(email.trim());
  const same =
    user != null && email.trim().toLowerCase() === user.email.toLowerCase();
  const valid = emailOk && !same && reason.trim() !== "";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !valid) return;
    change.mutate(
      { id: user.id, new_email: email.trim(), reason: reason.trim() },
      { onSuccess: onClose },
    );
  }

  return (
    <Dialog open={user != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change sign-in email</DialogTitle>
          {user && (
            <DialogDescription>
              {user.name} · <span className="font-mono">{user.email}</span>
            </DialogDescription>
          )}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 py-2">
          <div className="grid gap-2">
            <Label htmlFor="ce-email" required>
              New email
            </Label>
            <Input
              id="ce-email"
              type="email"
              autoComplete="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={email !== "" && (!emailOk || same)}
            />
            {same && (
              <p className="text-destructive text-xs">
                This is already their email.
              </p>
            )}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ce-reason" required>
              Reason
            </Label>
            <Textarea
              id="ce-reason"
              rows={3}
              maxLength={1000}
              placeholder="e.g. Moved to the company email after they left"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <p className="text-muted-foreground text-xs">
            {canApprove
              ? "The change happens now. They are signed out on every device and both addresses get a notice."
              : "Someone who approves email changes needs to approve this before it happens."}
          </p>
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Back
            </Button>
            <Button
              type="submit"
              variant="brand"
              loading={change.isPending}
              disabled={!valid || change.isPending}
            >
              {canApprove ? "Change email" : "Ask for approval"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Email changes waiting for approval, shown above the users list. */
export function PendingEmailChanges({ canDecide }: { canDecide: boolean }) {
  const { data } = useEmailChanges();
  const decide = useDecideEmailChange();
  const [rejecting, setRejecting] = useState<EmailChange | null>(null);
  const rows = data?.results ?? [];
  if (rows.length === 0) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4">
      <p className="text-sm font-semibold">
        {rows.length} email change{rows.length === 1 ? "" : "s"} waiting for
        approval
      </p>
      <ul className="mt-3 divide-y divide-amber-200/70">
        {rows.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
          >
            <div className="min-w-0 space-y-0.5">
              <p>
                <span className="font-medium">{c.user_name}</span>{" "}
                <span className="text-muted-foreground font-mono">
                  {c.old_email}
                </span>{" "}
                → <span className="font-mono font-medium">{c.new_email}</span>
              </p>
              <p className="text-muted-foreground text-xs">
                {c.requested_by_name
                  ? `Asked by ${c.requested_by_name}`
                  : "Asked"}{" "}
                on {formatDate(c.created_at)} · {c.reason}
              </p>
            </div>
            {canDecide && (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRejecting(c)}
                >
                  Reject
                </Button>
                <Button
                  size="sm"
                  variant="brand"
                  loading={
                    decide.isPending &&
                    decide.variables?.id === c.id &&
                    decide.variables.approve
                  }
                  disabled={decide.isPending}
                  onClick={() => decide.mutate({ id: c.id, approve: true })}
                >
                  Approve
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <ReasonDialog
        open={rejecting != null}
        onClose={() => setRejecting(null)}
        title="Reject email change"
        description={
          rejecting
            ? `${rejecting.user_name}: ${rejecting.new_email}`
            : undefined
        }
        confirmLabel="Reject"
        destructive
        pending={decide.isPending}
        onConfirm={(reason) =>
          rejecting &&
          decide.mutate(
            { id: rejecting.id, approve: false, reason },
            { onSuccess: () => setRejecting(null) },
          )
        }
      />
    </div>
  );
}
