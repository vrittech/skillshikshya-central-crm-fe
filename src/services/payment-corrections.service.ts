import { api } from "@/lib/api";
import type {
  PaymentChangeRequest,
  PaymentChangeStatus,
  RequestPaymentChangePayload,
} from "@/types/payment-changes";

export interface PaginatedPaymentChanges {
  count: number;
  results: PaymentChangeRequest[];
}

export const paymentCorrectionsService = {
  list: async (status?: PaymentChangeStatus): Promise<PaginatedPaymentChanges> => {
    const { data } = await api.get<PaginatedPaymentChanges>("/payment-changes/", {
      params: status ? { status } : undefined,
    });
    return data;
  },

  requestChange: async (
    leadId: number,
    enrollmentId: number,
    paymentId: number,
    payload: RequestPaymentChangePayload,
  ): Promise<PaymentChangeRequest> => {
    const { data } = await api.post<PaymentChangeRequest>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/request-change/`,
      payload,
    );
    return data;
  },

  approve: async (id: number): Promise<PaymentChangeRequest> => {
    const { data } = await api.post<PaymentChangeRequest>(`/payment-changes/${id}/approve/`);
    return data;
  },

  reject: async (id: number, reason: string): Promise<PaymentChangeRequest> => {
    const { data } = await api.post<PaymentChangeRequest>(`/payment-changes/${id}/reject/`, {
      reason,
    });
    return data;
  },
};
