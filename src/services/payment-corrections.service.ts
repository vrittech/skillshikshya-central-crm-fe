import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPayment,
  ApiPaymentCorrection,
  ApiPaymentCorrectionBody,
  PaymentCorrectionListParams,
} from "@/types/leads-api";

const BASE = "/payment-corrections/";

const paymentPath = (leadId: number, enrollmentId: number, paymentId: number) =>
  `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/`;

/** Correcting a payment takes two people: one asks, someone else approves. */
export const paymentCorrectionsService = {
  /** Send only the fields that change. Nothing changes until it is approved. */
  async request(leadId: number, enrollmentId: number, paymentId: number, body: ApiPaymentCorrectionBody) {
    const { data } = await api.post<ApiPaymentCorrection>(
      `${paymentPath(leadId, enrollmentId, paymentId)}request-correction/`,
      body,
    );
    return data;
  },
  /** Needs lead.approve_paymentchangerequest. */
  async list(params: PaymentCorrectionListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentCorrection>>(BASE, { params });
    return data;
  },
  /** 400 when the payment changed since: the correction is then marked outdated. */
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/reject/`, { reason });
    return data;
  },
  /** Only the person who asked, while it waits. */
  async withdraw(id: number) {
    const { data } = await api.post<ApiPaymentCorrection>(`${BASE}${id}/withdraw/`);
    return data;
  },
  /** One payment in full: the all-payments list leaves out its note. */
  async payment(leadId: number, enrollmentId: number, paymentId: number) {
    const { data } = await api.get<ApiPayment>(paymentPath(leadId, enrollmentId, paymentId));
    return data;
  },
};
