import { useCallback, useState } from "react";
import { Chip } from "@/components/chips";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRole } from "@/context/role";
import { formatDate } from "@/lib/leads-format";
import { localToday } from "@/lib/seats";

/** Why a certificate is issued early: the usual reasons, then Other with its own words. */
const EARLY_REASONS = ["Job application", "Visa / university", "Leaving early"] as const;
const OTHER = "Other";

/**
 * The date on the certificate (today unless changed). A later day is issuing
 * early: it needs the right to, and a reason; the Chat space is warned.
 */
export function useIssueDate() {
  const [day, setDay] = useState(localToday);
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const early = !!day && day > localToday();
  const reason = (choice === OTHER ? other : choice).trim();
  const reset = useCallback(() => {
    setDay(localToday());
    setChoice("");
    setOther("");
  }, []);
  return {
    day,
    setDay,
    choice,
    setChoice,
    other,
    setOther,
    early,
    /** Sent as early_reason; nothing when the date is not early. */
    earlyReason: early ? reason : "",
    reset,
  };
}

export type IssueDate = ReturnType<typeof useIssueDate>;

/** Whether the date can be given: set, not before the batch started, and early only with the right and a reason. */
export function issueReady(issue: IssueDate, canEarly: boolean, batchStart?: string | null) {
  if (!issue.day) return false;
  if (batchStart && issue.day < batchStart) return false;
  return !issue.early || (canEarly && issue.earlyReason !== "");
}

export function IssueDateField({ issue, batchStart }: { issue: IssueDate; batchStart?: string | null }) {
  const canEarly = useRole().can("certificates.issue_early");
  const today = localToday();
  const tooSoon = !!batchStart && !!issue.day && issue.day < batchStart;
  return (
    <div className="grid gap-3">
      <div className="grid gap-2">
        <Label htmlFor="cert-date" required>
          Completion date
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            id="cert-date"
            type="date"
            className="w-44"
            value={issue.day}
            min={batchStart ?? undefined}
            max={canEarly ? undefined : today}
            onChange={(e) => issue.setDay(e.target.value)}
          />
          {issue.early && canEarly && <Badge variant="warning">Issuing early</Badge>}
        </div>
        {tooSoon && batchStart && (
          <p className="text-destructive text-sm">Not before the batch started ({formatDate(batchStart)}).</p>
        )}
        {issue.early && !canEarly && (
          <p className="text-destructive text-sm">You can&apos;t issue certificates early.</p>
        )}
      </div>
      {issue.early && canEarly && (
        <div className="grid gap-2">
          <Label required>Why early</Label>
          <div className="flex flex-wrap gap-1.5">
            {[...EARLY_REASONS, OTHER].map((r) => (
              <Chip key={r} active={issue.choice === r} onClick={() => issue.setChoice(r)}>
                {r}
              </Chip>
            ))}
          </div>
          {issue.choice === OTHER && (
            <Input
              aria-label="Why early"
              value={issue.other}
              maxLength={255}
              autoFocus
              onChange={(e) => issue.setOther(e.target.value)}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** Cancel, Save only and Save and send, like the website admin. */
export function IssueButtons({
  disabled,
  pending,
  sending,
  onCancel,
  onIssue,
}: {
  disabled: boolean;
  pending: boolean;
  /** Which of the two is running. */
  sending: boolean;
  onCancel: () => void;
  onIssue: (send: boolean) => void;
}) {
  return (
    <DialogFooter>
      <Button variant="outline" onClick={onCancel}>
        Cancel
      </Button>
      <Button
        variant="outline"
        disabled={disabled || pending}
        loading={pending && !sending}
        onClick={() => onIssue(false)}
      >
        Save only
      </Button>
      <Button variant="brand" disabled={disabled || pending} loading={pending && sending} onClick={() => onIssue(true)}>
        Save and send
      </Button>
    </DialogFooter>
  );
}
