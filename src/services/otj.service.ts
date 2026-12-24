import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  OtjAddManyBody,
  OtjAddManyResult,
  OtjAddMemberBody,
  OtjAssignBody,
  OtjAssignManyBody,
  OtjAssignManyResult,
  OtjBatch,
  OtjBatchListParams,
  OtjBatchPayload,
  OtjMember,
  OtjMemberListParams,
  OtjPartner,
  OtjPartnerListParams,
  OtjPartnerPayload,
  OtjPayment,
  OtjPaymentListParams,
  OtjRecordPaymentBody,
  OtjUnassignManyResult,
} from "@/types/otj";

/** Partner colleges and companies: `/api/otj-partners/`. */
export const otjPartnersService = {
  async list(params: OtjPartnerListParams = {}) {
    const { data } = await api.get<Paginated<OtjPartner>>("/otj-partners/", { params });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<OtjPartner>(`/otj-partners/${id}/`);
    return data;
  },
  async create(payload: OtjPartnerPayload) {
    const { data } = await api.post<OtjPartner>("/otj-partners/", payload);
    return data;
  },
  async update(id: number, payload: OtjPartnerPayload) {
    const { data } = await api.patch<OtjPartner>(`/otj-partners/${id}/`, payload);
    return data;
  },
  /** Only a partner with no OTJ batches; otherwise switch it off. */
  async remove(id: number) {
    await api.delete(`/otj-partners/${id}/`);
  },
};

/** A partner's OTJ batches and the students in them: `/api/otj-batches/`. */
export const otjBatchesService = {
  async list(params: OtjBatchListParams = {}) {
    const { data } = await api.get<Paginated<OtjBatch>>("/otj-batches/", { params });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<OtjBatch>(`/otj-batches/${id}/`);
    return data;
  },
  async create(payload: OtjBatchPayload) {
    const { data } = await api.post<OtjBatch>("/otj-batches/", payload);
    return data;
  },
  async update(id: number, payload: OtjBatchPayload) {
    const { data } = await api.patch<OtjBatch>(`/otj-batches/${id}/`, payload);
    return data;
  },
  /** Only a batch with no members; otherwise close it. */
  async remove(id: number) {
    await api.delete(`/otj-batches/${id}/`);
  },
  /** Every member of the batch: a plain array, not paginated. */
  async members(id: number) {
    const { data } = await api.get<OtjMember[]>(`/otj-batches/${id}/members/`);
    return data;
  },
  /** Add one student: a new person (an existing lead with the phone is used) or a lead. */
  async addMember(id: number, body: OtjAddMemberBody) {
    const { data } = await api.post<OtjMember>(`/otj-batches/${id}/members/`, body);
    return data;
  },
  /** Add many at once. All or nothing: one bad row refuses the whole list. */
  async addMany(id: number, body: OtjAddManyBody) {
    const { data } = await api.post<OtjAddManyResult>(`/otj-batches/${id}/add-many/`, body);
    return data;
  },
  /** Ticked members get a course (batch optional). All or nothing; ones already there are skipped. */
  async assignMany(id: number, body: OtjAssignManyBody) {
    const { data } = await api.post<OtjAssignManyResult>(`/otj-batches/${id}/assign-many/`, body);
    return data;
  },
  /** Ticked members leave their course. Members with no course are skipped. */
  async unassignMany(id: number, members: number[], reason: string) {
    const { data } = await api.post<OtjUnassignManyResult>(`/otj-batches/${id}/unassign-many/`, {
      members,
      reason,
    });
    return data;
  },
  /** Ticked members leave the OTJ batch. All or nothing. */
  async removeMany(id: number, members: number[]) {
    const { data } = await api.post<{ removed: number }>(`/otj-batches/${id}/remove-many/`, { members });
    return data;
  },
};

/** Members across OTJ batches: `/api/otj-members/`. */
export const otjMembersService = {
  async list(params: OtjMemberListParams = {}) {
    const { data } = await api.get<Paginated<OtjMember>>("/otj-members/", { params });
    return data;
  },
  /** Change the fee (not below what the partner paid) or the notes. */
  async update(id: number, payload: { fee?: string; notes?: string }) {
    const { data } = await api.patch<OtjMember>(`/otj-members/${id}/`, payload);
    return data;
  },
  /** Refused once the partner paid for them or while they have a course. */
  async remove(id: number) {
    await api.delete(`/otj-members/${id}/`);
  },
  /** Give the member a course, and optionally a batch (joins, moves, or changes course). */
  async assign(id: number, body: OtjAssignBody) {
    const { data } = await api.post<OtjMember>(`/otj-members/${id}/assign/`, body);
    return data;
  },
  /** Not assigned: their OTJ enrollment is cancelled. A reason is required. */
  async unassign(id: number, reason: string) {
    const { data } = await api.post<OtjMember>(`/otj-members/${id}/unassign/`, { reason });
    return data;
  },
};

/** Partner payments, split into a line per student: `/api/otj-payments/`. */
export const otjPaymentsService = {
  async list(params: OtjPaymentListParams = {}) {
    const { data } = await api.get<Paginated<OtjPayment>>("/otj-payments/", { params });
    return data;
  },
  async record(body: OtjRecordPaymentBody) {
    const { data } = await api.post<OtjPayment>("/otj-payments/", body);
    return data;
  },
  /** Payments are never edited: void with a reason and record a new one. */
  async void(id: number, reason: string) {
    const { data } = await api.post<OtjPayment>(`/otj-payments/${id}/void/`, { reason });
    return data;
  },
};
