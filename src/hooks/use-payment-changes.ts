import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { refreshMoney } from "@/hooks/use-payment-corrections";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { PaymentChangeListParams } from "@/types/leads-api";

/* Payment edits from before corrections. No new ones are made: see use-payment-corrections.ts. */

/** One payment's earlier edits. */
export function usePaymentChanges(params: PaymentChangeListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Approve, reject (optional reason) or cancel an edit still waiting from before corrections. */
export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: "approve" | "reject" | "cancel"; reason?: string }) =>
      v.action === "approve"
        ? paymentChangesService.approve(v.id)
        : v.action === "reject"
          ? paymentChangesService.reject(v.id, v.reason)
          : paymentChangesService.cancel(v.id),
    onSuccess: (_d, v) => {
      toast.success(v.action === "approve" ? "Edit approved" : v.action === "reject" ? "Edit rejected" : "Edit cancelled");
      refreshMoney(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the edit")),
  });
}
