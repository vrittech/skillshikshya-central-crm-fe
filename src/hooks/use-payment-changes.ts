import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { ApiPaymentCorrectionBody, PaymentChangeListParams } from "@/types/payment-changes";

/** The right to see the Payment corrections page and approve or reject. */
export const APPROVE_PAYMENT_CORRECTIONS = "lead.approve_paymentchangerequest";

/** Pending and successful payments can be corrected, one waiting request at a time. */
export function canRequestCorrection(p: { status: string; pending_change?: number | null }) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_change;
}

/** A decision or a request changes the balance, the receipts and the history: refresh them all. */
function refreshMoney(qc: QueryClient) {
  for (const key of ["lead", "enrollments", "payments", "invoices", "payment-changes", "notifications", "money"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/** Payment corrections for the inbox: one status, newest first, paged. */
export function usePaymentChanges(params: PaymentChangeListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", "list", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** How many corrections are waiting (the menu count). */
export function useWaitingCorrections(enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", "waiting-count"],
    queryFn: async () => (await paymentChangesService.list({ status: "pending", page_size: 1 })).count,
    enabled,
    staleTime: 30_000,
  });
}

/** Ask for a correction of one payment. Errors are left to the dialog. */
export function useRequestPaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: ApiPaymentCorrectionBody }) =>
      paymentChangesService.request(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: (data) => {
      toast.success("Sent for approval", { description: data.change.summary.join("; ") });
      refreshMoney(qc);
    },
  });
}

/** Approve, reject (reason required) or withdraw a correction request. */
export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: "approve" | "reject" | "withdraw"; reason?: string }) =>
      v.action === "approve"
        ? paymentChangesService.approve(v.id)
        : v.action === "reject"
          ? paymentChangesService.reject(v.id, v.reason ?? "")
          : paymentChangesService.withdraw(v.id),
    onSuccess: (_d, v) => {
      toast.success(
        v.action === "approve"
          ? "Correction approved"
          : v.action === "reject"
            ? "Correction rejected"
            : "Request withdrawn",
      );
      refreshMoney(qc);
    },
    onError: (e) => {
      // A refused approval (outdated, amount) leaves the row changed: show it fresh.
      toast.error(apiErrorMessage(e, "Could not update the correction"));
      refreshMoney(qc);
    },
  });
}
