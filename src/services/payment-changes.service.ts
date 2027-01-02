import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentChange,
  ApiPaymentCorrectionBody,
  ApiPaymentCorrectionResult,
  PaymentChangeListParams,
} from "@/types/payment-changes";

const BASE = "/payment-changes/";

/** Payment corrections: ask another person to approve a wrong payment's fix. */
export const paymentChangesService = {
  /** 201: waiting for approval. Send only the fields that change. */
  async request(leadId: number, enrollmentId: number, paymentId: number, body: ApiPaymentCorrectionBody) {
    const { data } = await api.post<ApiPaymentCorrectionResult>(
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
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/withdraw/`);
    return data;
  },
};
