import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type {
  ApiPaymentCorrectionBody,
  ApiPaymentCorrectionRequest,
  ApiPaymentPendingChange,
  PaymentCorrectionListParams,
} from "@/types/leads-api";

/** Asking needs lead.change_payment; deciding needs the approve right. */
export function usePaymentCorrectionRights() {
  const { hasPerm } = useAuth();
  const request = hasPerm("lead.change_payment");
  const approve = hasPerm("lead.approve_paymentchangerequest");
  return { request, approve, any: request || approve };
}

/** Pending and successful payments can be corrected, one waiting request at a time. */
export function canRequestCorrection(p: {
  status: string;
  correction_waiting?: boolean;
  pending_correction?: ApiPaymentCorrectionRequest | null;
  pending_change?: ApiPaymentPendingChange | null;
}) {
  return (
    (p.status === "pending" || p.status === "successful") &&
    !p.correction_waiting &&
    !p.pending_correction &&
    !p.pending_change
  );
}

/** A correction changes balances, receipts and history: refresh them all. */
function refreshMoney(qc: QueryClient) {
  for (const key of [
    "lead",
    "enrollments",
    "payments",
    "invoices",
    "payment-change-requests",
    "payment-correction-count",
    "notifications",
  ]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

export function usePaymentCorrections(params: PaymentCorrectionListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-change-requests", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function usePaymentCorrectionWaitingCount(enabled = true) {
  return useQuery({
    queryKey: ["payment-correction-count"],
    queryFn: () => paymentChangesService.waitingCount(),
    enabled,
    staleTime: 30_000,
  });
}

/** Ask for a correction. Field errors are left to the dialog. */
export function useRequestPaymentCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      leadId: number;
      enrollmentId: number;
      paymentId: number;
      body: ApiPaymentCorrectionBody;
    }) => paymentChangesService.requestCorrection(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: () => {
      toast.success("Correction requested", {
        description: "Someone else with the approve right needs to approve it.",
      });
      refreshMoney(qc);
    },
  });
}

/** Approve, reject with a reason, or withdraw a waiting correction. */
export function useDecidePaymentCorrection() {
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
            : "Correction withdrawn",
      );
      refreshMoney(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the correction")),
  });
}
