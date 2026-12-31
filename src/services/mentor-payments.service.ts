import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  MentorMarkPaidResult,
  MentorPayment,
  MentorPaymentBody,
  MentorPaymentParams,
  MentorPaymentSummary,
} from "@/types/mentor-payments";

const BASE = "/mentor-payments/";

/** Mentor payments of course batches (not B2B training costs, which are /mentor-costs/). */
export const mentorPaymentsService = {
  async list(params: MentorPaymentParams = {}) {
    const { data } = await api.get<Paginated<MentorPayment>>(BASE, { params });
    return data;
  },
  async summary(params: MentorPaymentParams = {}) {
    const { data } = await api.get<MentorPaymentSummary>(`${BASE}summary/`, { params });
    return data;
  },
  async create(body: MentorPaymentBody) {
    const { data } = await api.post<MentorPayment>(BASE, body);
    return data;
  },
  async update(id: number, body: MentorPaymentBody) {
    const { data } = await api.patch<MentorPayment>(`${BASE}${id}/`, body);
    return data;
  },
  async remove(id: number) {
    await api.delete(`${BASE}${id}/`);
  },
  /** At most 200 ids; paid_on left out is today. */
  async markPaid(ids: number[], paid_on?: string) {
    const { data } = await api.post<MentorMarkPaidResult>(`${BASE}mark-paid/`, { ids, ...(paid_on ? { paid_on } : {}) });
    return data;
  },
};
