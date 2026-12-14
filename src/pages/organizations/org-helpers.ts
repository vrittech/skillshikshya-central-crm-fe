import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import type { LeadActionTarget } from "@/pages/leads/components/lead-action-dialogs";
import { leadsService } from "@/services/leads.service";
import type { ApiLead } from "@/types/leads-api";

/** What the call, follow-up and email dialogs need about an organization. */
export function targetOf(lead: ApiLead): LeadActionTarget {
  return {
    apiId: lead.id,
    fullName: lead.full_name || lead.reference_number || "Organization",
    assignedTo: lead.assigned_counselor != null ? String(lead.assigned_counselor) : null,
    assignedToName: lead.assigned_counselor_name,
    primaryPhone: lead.phone || lead.first_contact?.phone || undefined,
    secondaryPhone: lead.secondary_phone,
    email: lead.email || undefined,
  };
}

/** Move an organization to another stage. The backend keeps it in the history. */
export function useChangeStage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: number }) => leadsService.update(id, { status }),
    onSuccess: (lead) => {
      toast.success("Stage changed", { description: lead.full_name });
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change the stage")),
  });
}
