import { Award } from "lucide-react";
import { useState } from "react";
import { CertificateActions } from "@/components/certificate-actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useRole } from "@/context/role";
import { useCertificates, useGiveCertificates } from "@/hooks/use-certificates";
import { canSit } from "@/lib/seats";
import type { ApiEnrollment } from "@/types/leads-api";
import { IssueButtons, IssueDateField, issueReady, useIssueDate } from "../../certificates/issue-options";

/** Give this student the certificate of the batch they sit in: saved only, or saved and emailed. */
function GiveCertificateDialog({
  enrollment,
  open,
  onClose,
}: {
  enrollment: ApiEnrollment;
  open: boolean;
  onClose: () => void;
}) {
  const issue = useIssueDate();
  const canEarly = useRole().can("certificates.issue_early");
  const give = useGiveCertificates();
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Give certificate</DialogTitle>
          <DialogDescription>
            {[enrollment.course_name, enrollment.current_batch_name].filter(Boolean).join(" · ")}
          </DialogDescription>
        </DialogHeader>
        <IssueDateField issue={issue} />
        <IssueButtons
          disabled={!issueReady(issue, canEarly) || enrollment.current_batch == null}
          pending={give.isPending}
          sending={!!give.variables?.send}
          onCancel={onClose}
          onIssue={(send) =>
            enrollment.current_batch != null &&
            give.mutate(
              {
                courseBatch: enrollment.current_batch,
                enrollments: [enrollment.id],
                completedOn: issue.day,
                earlyReason: issue.earlyReason || undefined,
                send,
              },
              { onSuccess: onClose },
            )
          }
        />
      </DialogContent>
    </Dialog>
  );
}

/** The student's certificates: number, PDF, Print and Send; Give certificate when they sit in a batch without one. */
export function CertificateLine({ enrollment }: { enrollment: ApiEnrollment }) {
  const { can } = useRole();
  const canManage = can("enrollment.manage");
  const [giving, setGiving] = useState(false);
  const seated = canSit(enrollment) && enrollment.current_batch != null;
  const { data } = useCertificates({ enrollment: enrollment.id }, seated || enrollment.status === "completed");
  const live = (data?.results ?? []).filter((c) => !c.cancelled_at);
  const canGive = canManage && seated && !!data && !live.some((c) => c.course_batch === enrollment.current_batch);
  if (live.length === 0 && !canGive) return null;
  return (
    <div className="mt-2 space-y-1">
      {live.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-1.5">
            <Award className="text-brand-container size-4" />
            Certificate <span className="font-mono">{c.number}</span>
          </span>
          <CertificateActions certificate={c} canSend={canManage} />
        </div>
      ))}
      {canGive && (
        <>
          <Button size="sm" variant="outline" onClick={() => setGiving(true)}>
            <Award /> Give certificate
          </Button>
          <GiveCertificateDialog enrollment={enrollment} open={giving} onClose={() => setGiving(false)} />
        </>
      )}
    </div>
  );
}
