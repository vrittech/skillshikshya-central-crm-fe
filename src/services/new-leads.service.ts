import { api } from "@/lib/api";

/** A lead someone else gave the signed-in user that they haven't said "Got it" to. */
export interface NewLead {
  id: number;
  reference_number: string;
  name: string;
  phone: string;
  course: string;
  source: string;
  assigned_at: string | null;
  workspace: string;
  workspace_name: string;
}

export interface NewLeads {
  count: number;
  /** Every new lead's id, for "Got it" (results holds only the first ones). */
  ids: number[];
  results: NewLead[];
}

export const newLeadsService = {
  async mine() {
    const { data } = await api.get<NewLeads>("/my-new-leads/");
    return data;
  },
  async gotIt(ids: number[]) {
    await api.post("/my-new-leads/got-it/", { ids });
  },
};
