import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type { ApiPaymentEditBody, ApiPaymentPendingChange, PaymentChangeListParams } from "@/types/leads-api";

/** Payment editors request corrections; a separate right approves or rejects them. */
export function usePaymentEditRights() {
  const { hasPerm } = useAuth();
  const request = hasPerm("lead.change_payment");
  const approve = hasPerm("lead.approve_paymentchangerequest");
  return { request, approve };
}

/** Pending and successful payments can be edited, one edit at a time. */
export function canEditPayment(p: { status: string; pending_change?: ApiPaymentPendingChange | null }) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_change;
}

/** An applied edit changes the balance, the receipt and the history: refresh them all. */
function refreshMoney(qc: QueryClient) {
  for (const key of ["lead", "enrollments", "payments", "invoices", "payment-changes", "notifications"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/** Payment edits: waiting, mine, or one payment's. */
export function usePaymentChanges(params: PaymentChangeListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Edit a payment, or ask for the edit. Errors are left to the dialog. */
export function useEditPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: ApiPaymentEditBody }) =>
      paymentChangesService.edit(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: (data) => {
      if (data.applied) toast.success("Payment updated");
      else toast.success("Sent for approval", { description: data.change.summary.join("; ") });
      refreshMoney(qc);
    },
  });
}

/** Approve, reject with a reason, or cancel a waiting correction. */
export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; action: "approve" | "reject" | "cancel"; reason?: string }) =>
      v.action === "approve"
        ? paymentChangesService.approve(v.id)
        : v.action === "reject"
          ? paymentChangesService.reject(v.id, v.reason)
          : paymentChangesService.cancel(v.id),
    onSuccess: (data, v) => {
      if (data.status === "outdated") {
        toast.warning("Correction is outdated", { description: data.reject_reason });
        refreshMoney(qc);
        return;
      }
      toast.success(v.action === "approve" ? "Edit approved" : v.action === "reject" ? "Edit rejected" : "Edit cancelled");
      refreshMoney(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the edit")),
  });
}
