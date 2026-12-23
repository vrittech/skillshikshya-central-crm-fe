import { Download, Printer, Send, Trash2 } from "lucide-react";
import { useState } from "react";
import { HardDeleteDialog } from "@/components/hard-delete-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth";
import {
  useDeleteCertificate,
  useOpenCertificate,
  usePrintCertificate,
  useSendCertificate,
} from "@/hooks/use-certificates";
import { formatDate } from "@/lib/leads-format";
import { localToday } from "@/lib/seats";
import type { Certificate } from "@/types/certificates";

/** A live certificate dated after today: "Issued early · completes 25 Jan 2027", and whether the student left since. */
export function EarlyBadge({ certificate, className }: { certificate: Certificate; className?: string }) {
  if (certificate.cancelled_at || !(certificate.completed_on > localToday())) return null;
  return (
    <span className={className}>
      <Badge variant="warning" title={certificate.early_reason || undefined}>
        Issued early · completes {formatDate(certificate.completed_on)}
      </Badge>
      {certificate.left_early_noticed_at && (
        <Badge variant="secondary" className="bg-destructive/10 text-destructive ml-1">
          Student left
        </Badge>
      )}
    </span>
  );
}

/** Delete a certificate for good: its number stops verifying, and it can be given again. */
export function DeleteCertificateDialog({
  certificate,
  onClose,
}: {
  certificate: Certificate | null;
  onClose: () => void;
}) {
  const del = useDeleteCertificate();
  return (
    <HardDeleteDialog
      open={certificate != null}
      onClose={onClose}
      title={`Delete certificate ${certificate?.number ?? ""}?`}
      subtitle={certificate ? `${certificate.student_name} · ${certificate.course_name}` : undefined}
      warning={
        <>
          <span className="text-destructive font-medium">The certificate will be deleted.</span> Its verify link
          stops working, and emails that sent it stay without it. To keep a record instead, Cancel it.
        </>
      }
      confirmName={certificate?.number}
      confirmLabel="Delete certificate"
      pending={del.isPending}
      onConfirm={() => certificate && del.mutate(certificate.id, { onSuccess: onClose })}
    />
  );
}

/** Open or print the certificate PDF, and send it to the student (a saved-only one) or again. */
export function CertificateActions({ certificate, canSend }: { certificate: Certificate; canSend: boolean }) {
  const open = useOpenCertificate();
  const print = usePrintCertificate();
  const send = useSendCertificate();
  const { hasPerm } = useAuth();
  const canDelete = hasPerm("course.delete_certificate");
  const [deleting, setDeleting] = useState(false);
  const live = !certificate.cancelled_at;
  const sent = certificate.email_sent_at != null;
  return (
    <div className="flex items-center gap-1">
      <EarlyBadge certificate={certificate} />
      {live && !sent && <Badge variant="warning">Not sent</Badge>}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => open.mutate(certificate.id)}
        loading={open.isPending}
        aria-label="Open certificate"
      >
        <Download /> PDF
      </Button>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => print.mutate(certificate.id)}
        loading={print.isPending}
        aria-label="Print certificate"
      >
        <Printer /> Print
      </Button>
      {canSend && live && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => send.mutate(certificate.id)}
          loading={send.isPending}
          aria-label={sent ? "Send certificate again" : "Send certificate"}
        >
          <Send /> {sent ? "Send again" : "Send"}
        </Button>
      )}
      {canDelete && (
        <Button
          size="icon"
          variant="ghost"
          className="text-muted-foreground hover:text-destructive size-8"
          onClick={() => setDeleting(true)}
          title="Delete certificate"
          aria-label="Delete certificate"
        >
          <Trash2 />
        </Button>
      )}
      {canDelete && (
        <DeleteCertificateDialog certificate={deleting ? certificate : null} onClose={() => setDeleting(false)} />
      )}
    </div>
  );
}
