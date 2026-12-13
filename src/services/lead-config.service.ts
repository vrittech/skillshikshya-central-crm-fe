import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiCampaign,
  ApiInstitution,
  ApiLeadAction,
  ApiLeadPriority,
  ApiLeadSource,
  ApiLeadStatus,
  ApiLeadTag,
  ApiLearningMode,
  ApiPaymentAccount,
} from "@/types/leads-api";

export interface ListParams {
  page?: number;
  page_size?: number;
  search?: string;
  is_active?: boolean;
  ordering?: string;
}

/** Small CRUD factory shared by every lead-config lookup endpoint. */
export function crud<T extends { id: number }, P>(base: string) {
  return {
    async list(params: ListParams = {}) {
      const { data } = await api.get<Paginated<T>>(base, { params });
      return data;
    },
    async get(id: number) {
      const { data } = await api.get<T>(`${base}${id}/`);
      return data;
    },
    async create(payload: P) {
      const { data } = await api.post<T>(base, payload);
      return data;
    },
    async update(id: number, payload: Partial<P>) {
      const { data } = await api.patch<T>(`${base}${id}/`, payload);
      return data;
    },
    async remove(id: number) {
      await api.delete(`${base}${id}/`);
    },
  };
}

/** One lead moved off a source, as POST /lead-sources/{id}/reassign/ takes it. */
export interface SourceMove {
  lead: number;
  /** null leaves the lead with no source. */
  to: number | null;
}

export interface ReassignPayload {
  /** Target for every lead not named in `moves`. Omit to move only the named ones. */
  to?: number | null;
  moves?: SourceMove[];
}

/** A lead holding a source, as GET /lead-sources/{id}/leads/ returns it. */
export interface ApiSourceLead {
  id: number;
  reference_number: string | null;
  full_name: string;
  username: string | null;
  phone: string | null;
  status_name: string | null;
  status_color: string | null;
  assigned_counselor_name: string | null;
  created_at: string;
  is_archived: boolean;
  is_deleted: boolean;
}

export const leadSourcesService = {
  ...crud<ApiLeadSource, Omit<ApiLeadSource, "id">>("/lead-sources/"),
  /** The leads holding this source — the ones that block deleting it. */
  async leads(id: number, params: { page?: number; page_size?: number } = {}) {
    const { data } = await api.get<Paginated<ApiSourceLead>>(`/lead-sources/${id}/leads/`, {
      params,
    });
    return data;
  },
  /** Move this source's leads elsewhere so the source can be deleted. */
  async reassign(id: number, payload: ReassignPayload) {
    const { data } = await api.post<{ moved: number; remaining: number }>(
      `/lead-sources/${id}/reassign/`,
      payload,
    );
    return data;
  },
};
export const campaignsService = crud<ApiCampaign, Omit<ApiCampaign, "id" | "source_name">>("/campaigns/");
export const leadStatusesService = crud<ApiLeadStatus, Omit<ApiLeadStatus, "id">>("/lead-statuses/");
export const leadPrioritiesService = crud<ApiLeadPriority, Omit<ApiLeadPriority, "id">>("/lead-priorities/");
export const leadTagsService = crud<ApiLeadTag, Omit<ApiLeadTag, "id">>("/lead-tags/");

type LeadActionInput = Pick<ApiLeadAction, "name" | "kind" | "show_on_leads">;

/** Settings › Actions: all of them, in order (no pages). */
export const leadActionsService = {
  async list() {
    const { data } = await api.get<ApiLeadAction[]>("/lead-actions/");
    return data;
  },
  async create(payload: LeadActionInput) {
    const { data } = await api.post<ApiLeadAction>("/lead-actions/", payload);
    return data;
  },
  async update(id: number, payload: Partial<LeadActionInput>) {
    const { data } = await api.patch<ApiLeadAction>(`/lead-actions/${id}/`, payload);
    return data;
  },
  /** Its leads lose it; those it set aside go back to Responded. */
  async remove(id: number) {
    await api.delete(`/lead-actions/${id}/`);
  },
  async reorder(ids: number[]) {
    const { data } = await api.post<ApiLeadAction[]>("/lead-actions/reorder/", { ids });
    return data;
  },
};
export const learningModesService = crud<ApiLearningMode, Omit<ApiLearningMode, "id">>(
  "/learning-modes/",
);
export const paymentAccountsService = {
  ...crud<ApiPaymentAccount, Omit<ApiPaymentAccount, "id">>("/payment-accounts/"),
  /** Move every payment to another account (each logged), then delete this one. */
  async moveAndDelete(id: number, moveTo: number) {
    const { data } = await api.post<{ moved: number }>(`/payment-accounts/${id}/move-and-delete/`, {
      move_to: moveTo,
    });
    return data;
  },
};
export const institutionsService = crud<ApiInstitution, Omit<ApiInstitution, "id">>(
  "/institutions/",
);
