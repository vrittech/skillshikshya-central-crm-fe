import { Download } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/api";
import { callsService } from "@/services/calls.service";
import type { CallsListParams } from "@/types/calls-api";

/** Downloads every call the filters pick, on all pages, in the list's order. */
export function ExportCallsButton({ params, disabled }: { params: CallsListParams; disabled?: boolean }) {
  const [exporting, setExporting] = useState(false);

  async function download() {
    setExporting(true);
    try {
      await callsService.exportCsv(params);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export the calls"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button variant="outline" loading={exporting} disabled={disabled} onClick={() => void download()}>
      <Download /> Export CSV
    </Button>
  );
}
