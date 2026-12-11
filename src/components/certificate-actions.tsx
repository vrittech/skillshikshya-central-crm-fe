import { Download, Printer, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useOpenCertificate, usePrintCertificate, useSendCertificate } from "@/hooks/use-certificates";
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

/** Open or print the certificate PDF, and send it to the student (a saved-only one) or again. */
export function CertificateActions({ certificate, canSend }: { certificate: Certificate; canSend: boolean }) {
  const open = useOpenCertificate();
  const print = usePrintCertificate();
  const send = useSendCertificate();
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
    </div>
  );
}
