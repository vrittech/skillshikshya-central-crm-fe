import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { PaymentChangeDecision, PaymentChangeListParams, RequestChangeBody } from "@/types/payment-changes";

const DONE = { approve: "Correction approved", reject: "Correction rejected", cancel: "Correction withdrawn" };

/** A decision moves the balance, the receipt and the history: fetch them all again. */
function refreshMoney(qc: QueryClient) {
  for (const key of ["payment-changes", "lead", "enrollments", "payments", "invoices"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/** One tab of the inbox, a page at a time. Needs the approve right. */
export function usePaymentChanges(params: PaymentChangeListParams) {
  return useQuery({
    queryKey: ["payment-changes", "list", params],
    queryFn: () => paymentChangesService.list(params),
    placeholderData: keepPreviousData,
  });
}

/** How many wait, for the menu. */
export function useWaitingChangesCount() {
  return useQuery({
    queryKey: ["payment-changes", "waiting-count"],
    queryFn: async () => (await paymentChangesService.list({ status: "pending", page_size: 1 })).count,
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
  });
}

/** Ask for a correction. The dialog shows the errors, on their fields. */
export function useRequestChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: RequestChangeBody }) =>
      paymentChangesService.request(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: () => {
      toast.success("Sent for approval");
      refreshMoney(qc);
    },
  });
}

/** Approve, reject (with a reason) or withdraw a waiting correction. */
export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: PaymentChangeDecision) => paymentChangesService.decide(v),
    onSuccess: (_data, v) => void toast.success(DONE[v.action]),
    onError: (e) => void toast.error(apiErrorMessage(e, "Could not update the correction")),
    // After an error too: an outdated request leaves the Waiting tab.
    onSettled: () => refreshMoney(qc),
  });
}
