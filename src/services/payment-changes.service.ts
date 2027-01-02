import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentCorrectionBody,
  ApiPaymentCorrectionRequest,
  PaymentCorrectionListParams,
} from "@/types/leads-api";

const BASE = "/payment-change-requests/";

/**
 * Payment corrections: a user with lead.change_payment asks, and a different
 * user with lead.approve_paymentchangerequest decides.
 */
export const paymentChangesService = {
  async requestCorrection(
    leadId: number,
    enrollmentId: number,
    paymentId: number,
    body: ApiPaymentCorrectionBody,
  ) {
    const { data } = await api.post<ApiPaymentCorrectionRequest>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/request-correction/`,
      body,
    );
    return data;
  },

  async list(params: PaymentCorrectionListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentCorrectionRequest>>(BASE, { params });
    return data;
  },

  /**
   * Waiting count for the menu. The backend may expose a small count endpoint;
   * if it does not, the paginated list count is the same number.
   */
  async waitingCount() {
    try {
      const { data } = await api.get<{ count?: number; waiting_count?: number; waiting?: number }>(
        `${BASE}waiting-count/`,
      );
      return data.waiting_count ?? data.count ?? data.waiting ?? 0;
    } catch {
      const page = await paymentChangesService.list({ status: "pending", page_size: 1 });
      return page.count;
    }
  },

  async approve(id: number) {
    const { data } = await api.post<ApiPaymentCorrectionRequest>(`${BASE}${id}/approve/`);
    return data;
  },

  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiPaymentCorrectionRequest>(`${BASE}${id}/reject/`, { reason });
    return data;
  },

  async withdraw(id: number) {
    const { data } = await api.post<ApiPaymentCorrectionRequest>(`${BASE}${id}/withdraw/`);
    return data;
  },
};
