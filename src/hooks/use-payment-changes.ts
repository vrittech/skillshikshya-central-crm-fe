import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { paymentChangesService } from "@/services/payment-changes.service";
import type {
  ApiPaymentCorrectionRequest,
  ApiPaymentPendingCorrection,
  PaymentCorrectionListParams,
} from "@/types/payment-changes";

/**
 * Who may do what in the correction flow:
 * - ask (`lead.change_payment`) requests a correction from a payment row;
 * - decide (`lead.approve_paymentchangerequest`) sees the inbox and approves
 *   or rejects other people's requests.
 * The backend still enforces both, and never lets someone decide their own.
 */
export function usePaymentCorrectionRights() {
  const { hasPerm } = useAuth();
  const ask = hasPerm("lead.change_payment");
  const decide = hasPerm("lead.approve_paymentchangerequest");
  return { ask, decide };
}

/** Pending and successful payments can be corrected, one waiting request at a time. */
export function canRequestCorrection(p: {
  status: string;
  pending_correction?: ApiPaymentPendingCorrection | null;
}) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_correction;
}

/**
 * A correction changes the balance, payment, receipt, history and inbox:
 * refresh them all. Also called after a failed decision because approving an
 * outdated request saves the Outdated status and then returns an error.
 */
export function refreshCorrectionMoney(qc: QueryClient) {
  for (const key of ["lead", "enrollments", "payments", "invoices", "payment-changes", "notifications"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

/** Correction requests: inbox tabs, or one payment's requests. */
export function usePaymentCorrections(params: PaymentCorrectionListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", "list", params],
    queryFn: () => paymentChangesService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * How many corrections wait for approval, for the sidebar badge.
 * Only fetched for people who can open the inbox; after any decision
 * `refreshCorrectionMoney` invalidates it with the rest of "payment-changes".
 */
export function useWaitingCorrectionCount(enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", "waiting-count"],
    queryFn: () => paymentChangesService.list({ status: "pending", page_size: 1 }),
    enabled,
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
  });
}

/** Ask for a correction. Errors are left to the dialog so field errors sit under their inputs. */
export function useRequestPaymentCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      leadId: number;
      enrollmentId: number;
      paymentId: number;
      body: ApiPaymentCorrectionRequest;
    }) => paymentChangesService.request(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: (change) => {
      toast.success("Correction sent for approval", { description: change.summary.join("; ") });
      refreshCorrectionMoney(qc);
    },
  });
}

/**
 * Approve, reject (with a required reason), or withdraw a waiting request.
 * On error we also refresh money/list state: an approve of a stale request
 * commits Outdated before returning the refusal.
 */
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
      refreshCorrectionMoney(qc);
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not update the correction"));
      refreshCorrectionMoney(qc);
    },
  });
}
