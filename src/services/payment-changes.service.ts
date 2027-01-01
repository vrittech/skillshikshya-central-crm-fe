import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  PaymentChangeDecision,
  PaymentChangeListParams,
  PaymentChangeRequest,
  RequestChangeBody,
} from "@/types/payment-changes";

const BASE = "/payment-changes/";

/** Correcting a payment: asked for by one person, approved by another. */
export const paymentChangesService = {
  async request(leadId: number, enrollmentId: number, paymentId: number, body: RequestChangeBody) {
    const { data } = await api.post<PaymentChangeRequest>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/request-change/`,
      body,
    );
    return data;
  },
  async list(params: PaymentChangeListParams) {
    const { data } = await api.get<Paginated<PaymentChangeRequest>>(BASE, { params });
    return data;
  },
  async decide({ id, action, ...body }: PaymentChangeDecision) {
    const { data } = await api.post<PaymentChangeRequest>(`${BASE}${id}/${action}/`, body);
    return data;
  },
};
