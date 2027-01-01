import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type { ApiPaymentChange, PaymentChangeBody, PaymentChangeListParams } from "@/types/payment-changes";

const BASE = "/payment-changes/";

export const paymentChangesService = {
  async request(leadId: number, enrollmentId: number, paymentId: number, body: PaymentChangeBody) {
    const { data } = await api.post<ApiPaymentChange>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/request-change/`,
      body,
    );
    return data;
  },
  async list(params: PaymentChangeListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentChange>>(BASE, { params });
    return data;
  },
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/reject/`, { reason });
    return data;
  },
  async withdraw(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/cancel/`);
    return data;
  },
};
