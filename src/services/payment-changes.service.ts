import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentChange,
  PaymentChangeListParams,
} from "@/types/leads-api";

const BASE = "/payment-changes/";

/** Payment edits from before corrections: the record, and any still waiting. New ones are corrections. */
export const paymentChangesService = {
  async list(params: PaymentChangeListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentChange>>(BASE, { params });
    return data;
  },
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason?: string) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/reject/`, reason ? { reason } : {});
    return data;
  },
  async cancel(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/cancel/`);
    return data;
  },
};
