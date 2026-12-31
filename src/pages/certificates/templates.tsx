import { NoAccess } from "@/components/no-access";
import { useCertificateTemplateRights } from "@/hooks/use-certificate-templates";
import { CertificateTemplatesSettingsPanel } from "../settings/certificate-templates-settings";

/** Certificate templates, for anyone with a template right. */
export default function CertificateTemplatesPage() {
  const { canOpen } = useCertificateTemplateRights();
  if (!canOpen) return <NoAccess />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Certificate templates</h1>
      <CertificateTemplatesSettingsPanel />
    </div>
  );
}
