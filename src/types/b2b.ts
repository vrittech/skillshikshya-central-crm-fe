/** B2B workspace: one lead is one organization (college, company, bank…). */

/** A kind of organization (Settings › Sectors), e.g. College, Bank. */
export interface ApiSector {
  id: number;
  name: string;
  position: number;
  is_active: boolean;
  /** Organizations in this sector. */
  lead_count?: number;
}

/** A person at an organization. */
export interface ApiLeadContact {
  id: number;
  lead: number;
  name: string;
  designation: string;
  phone: string;
  email: string;
  /** Don't email: left out of bulk emails. */
  no_email: boolean;
  notes: string;
  position: number;
  created_at: string;
  created_by_name: string | null;
}

export type LeadContactInput = Pick<ApiLeadContact, "name" | "designation" | "phone" | "email" | "no_email" | "notes">;

/** GET /leads/stage-counts/: organizations per stage (status null: no stage). */
export interface ApiStageCount {
  status: number | null;
  count: number;
}
