import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type { ApiLeadContact, ApiSector, ApiStageCount, LeadContactInput } from "@/types/b2b";
import type { ApiPhoneMatch } from "@/types/leads-api";
import { crud } from "./lead-config.service";
import type { LeadListParams } from "./leads.service";

/** Settings › Sectors. */
export const sectorsService = crud<ApiSector, Omit<ApiSector, "id" | "lead_count">>("/sectors/");

const contactsBase = (leadId: number) => `/leads/${leadId}/contacts/`;

/** The people at an organization. */
export const contactsService = {
  async list(leadId: number) {
    const { data } = await api.get<Paginated<ApiLeadContact> | ApiLeadContact[]>(contactsBase(leadId), {
      params: { page_size: 100 },
    });
    return Array.isArray(data) ? data : data.results;
  },
  async add(leadId: number, body: LeadContactInput) {
    const { data } = await api.post<ApiLeadContact>(contactsBase(leadId), body);
    return data;
  },
  async update(leadId: number, id: number, body: Partial<LeadContactInput>) {
    const { data } = await api.patch<ApiLeadContact>(`${contactsBase(leadId)}${id}/`, body);
    return data;
  },
  async remove(leadId: number, id: number) {
    await api.delete(`${contactsBase(leadId)}${id}/`);
  },
};

export const b2bLeadsService = {
  /** Organizations with a name like this one. */
  async nameMatch(name: string, exclude?: number) {
    const { data } = await api.get<ApiPhoneMatch[]>("/leads/name-match/", { params: { name, exclude } });
    return data;
  },
  /** Organizations per stage, with the list's filters. */
  async stageCounts(params: LeadListParams) {
    const { data } = await api.get<ApiStageCount[]>("/leads/stage-counts/", { params });
    return data;
  },
};
