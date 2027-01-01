import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { paymentCorrectionsService } from "@/services/payment-corrections.service";
import type {
  PaymentChangeStatus,
  RequestPaymentChangePayload,
} from "@/types/payment-changes";

export const paymentCorrectionKeys = {
  all: ["payment-changes"] as const,
  list: (status?: PaymentChangeStatus) => ["payment-changes", "list", status ?? "all"] as const,
};

export function usePaymentCorrections(status?: PaymentChangeStatus, enabled = true) {
  return useQuery({
    queryKey: paymentCorrectionKeys.list(status),
    queryFn: () => paymentCorrectionsService.list(status),
    enabled,
  });
}

export function useRequestPaymentCorrection(leadId: number, enrollmentId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      paymentId,
      payload,
    }: {
      paymentId: number;
      payload: RequestPaymentChangePayload;
    }) => paymentCorrectionsService.requestChange(leadId, enrollmentId, paymentId, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: paymentCorrectionKeys.all });
      qc.invalidateQueries({ queryKey: ["leads", leadId] });
      qc.invalidateQueries({ queryKey: ["enrollments"] });
    },
  });
}

export function useApprovePaymentCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => paymentCorrectionsService.approve(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: paymentCorrectionKeys.all });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["enrollments"] });
    },
  });
}

export function useRejectPaymentCorrection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      paymentCorrectionsService.reject(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: paymentCorrectionKeys.all });
    },
  });
}
