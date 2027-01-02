import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type { PaymentChangeRequest, PaymentChangeStatus } from "@/types/payment-changes";

export interface PaymentChangeListParams {
  status?: PaymentChangeStatus;
  payment?: number;
  enrollment?: number;
  page?: number;
  page_size?: number;
}

export const paymentChangesService = {
  async list(params: PaymentChangeListParams = {}) {
    const { data } = await api.get<Paginated<PaymentChangeRequest>>("/payment-changes/", {
      params,
    });
    return data;
  },

  /** Approve a waiting correction: applies the payment change at once. */
  async approve(id: number) {
    const { data } = await api.post<PaymentChangeRequest>(`/payment-changes/${id}/approve/`);
    return data;
  },

  /** Reject a waiting correction with a reason; the payment stays as it is. */
  async reject(id: number, reason: string) {
    const { data } = await api.post<PaymentChangeRequest>(`/payment-changes/${id}/reject/`, {
      reason,
    });
    return data;
  },

  /** The requester takes back their own waiting correction. */
  async withdraw(id: number) {
    const { data } = await api.post<PaymentChangeRequest>(`/payment-changes/${id}/withdraw/`);
    return data;
  },
};
