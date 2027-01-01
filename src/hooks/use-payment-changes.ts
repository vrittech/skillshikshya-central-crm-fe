import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { PaymentChangeBody, PaymentChangeListParams, PaymentChangeNote } from "@/types/payment-changes";

/** Who may ask for a payment to be corrected, and who may approve or reject it. */
export function useCorrectionRights() {
  const { hasPerm } = useAuth();
  const ask = hasPerm("lead.change_payment");
  const approve = hasPerm("lead.approve_paymentchangerequest");
  return { ask, approve, any: ask || approve };
}

/** Pending and successful payments can be corrected, one request at a time. */
export function canCorrect(p: { status: string; pending_change: PaymentChangeNote | null }) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_change;
}

/** An approved correction changes the balance, the receipt and the history: refresh them all. */
function refreshMoney(qc: QueryClient) {
  for (const key of ["lead", "enrollments", "payments", "invoices", "payment-changes", "notifications"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

export function usePaymentChanges(params: PaymentChangeListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** How many corrections wait, for the menu. Asked only when the user can approve. */
export function useWaitingCorrections() {
  const { approve } = useCorrectionRights();
  const q = usePaymentChanges({ status: "pending", page_size: 1 }, approve);
  return q.data?.count ?? 0;
}

/** Ask for a correction. Errors are left to the dialog. */
export function useRequestCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: PaymentChangeBody }) =>
      paymentChangesService.request(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: () => {
      toast.success("Sent for approval");
      refreshMoney(qc);
    },
  });
}

export type Decision =
  | { id: number; action: "approve" | "withdraw" }
  | { id: number; action: "reject"; reason: string };

const DONE = { approve: "Correction approved", reject: "Correction rejected", withdraw: "Correction withdrawn" };

/** Approve, reject or withdraw a waiting correction. */
export function useDecideCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: Decision) =>
      v.action === "reject" ? paymentChangesService.reject(v.id, v.reason) : paymentChangesService[v.action](v.id),
    onSuccess: (_data, v) => toast.success(DONE[v.action]),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the correction")),
    // After a refusal too: the request may have become outdated, or someone else decided it.
    onSettled: () => refreshMoney(qc),
  });
}
