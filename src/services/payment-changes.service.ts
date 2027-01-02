import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentCorrection,
  ApiPaymentCorrectionRequest,
  PaymentCorrectionListParams,
} from "@/types/payment-changes";

const BASE = "/payment-corrections/";

/**
 * Payment correction requests.
 *
 * A payment is never edited directly: someone with `lead.change_payment`
 * asks for a correction, and someone else with
 * `lead.approve_paymentchangerequest` approves or rejects it. The requester
 * can withdraw their own request while it waits.
 */
export const paymentChangesService = {
  /** Ask for a correction to one payment. Only changed fields and the reason are sent. */
  async request(
    leadId: number,
    enrollmentId: number,
    paymentId: number,
    body: ApiPaymentCorrectionRequest,
  ) {
    const { data } = await api.post<ApiPaymentCorrection>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/correction-requests/`,
      body,
    );
    return data;
  },
  /** The approval inbox and request record, newest first. */
  async list(params: PaymentCorrectionListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentCorrection>>(BASE, { params });
    return data;
  },
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/reject/`, { reason });
    return data;
  },
  async withdraw(id: number) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/withdraw/`);
    return data;
  },
};
