import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiTeamsAccount,
  ApiTeamsAccountParams,
  ApiTeamsLicence,
  ApiTeamsLicenceParams,
  ApiTeamsStudentOption,
  ApiTeamsSummary,
} from "@/types/leads-api";

export interface GiveLicencePayload {
  enrollment: number;
  /** A ready account, or a Teams email typed in (added to the accounts if new). */
  teams_account?: number;
  account_email?: string;
  /** Saved encrypted on the licence and emailed when send_details is on. */
  password?: string;
  /** Left out: as the course is ticked. */
  is_coding?: boolean;
  send_details?: boolean;
}

export interface EditLicencePayload {
  account_email?: string;
  /** Blank keeps the saved password. */
  password?: string;
  is_coding?: boolean;
}

/** Microsoft Teams accounts and the licences given to students. */
export const teamsService = {
  async licences(params: ApiTeamsLicenceParams = {}) {
    const { data } = await api.get<Paginated<ApiTeamsLicence>>(
      "/teams-licences/",
      { params },
    );
    return data;
  },

  async accounts(params: ApiTeamsAccountParams = {}) {
    const { data } = await api.get<ApiTeamsAccount[]>("/teams-accounts/", {
      params,
    });
    return data;
  },

  async summary() {
    const { data } = await api.get<ApiTeamsSummary>("/teams-accounts/summary/");
    return data;
  },

  async addAccounts(emails: string[]) {
    const { data } = await api.post<{ added: string[]; existing: string[] }>(
      "/teams-accounts/",
      {
        emails,
      },
    );
    return data;
  },

  async retire(id: number, reason: string) {
    const { data } = await api.post<ApiTeamsAccount>(
      `/teams-accounts/${id}/retire/`,
      { reason },
    );
    return data;
  },

  async restore(id: number) {
    const { data } = await api.post<ApiTeamsAccount>(
      `/teams-accounts/${id}/restore/`,
    );
    return data;
  },

  async give(payload: GiveLicencePayload) {
    const { data } = await api.post<ApiTeamsLicence>(
      "/teams-licences/",
      payload,
    );
    return data;
  },

  /** Blank password: the saved one. */
  async sendDetails(id: number, password = "") {
    const { data } = await api.post<ApiTeamsLicence>(
      `/teams-licences/${id}/send-details/`,
      {
        password,
      },
    );
    return data;
  },

  /** The welcome email without Teams, for a student whose access waits for payment. No licence is given. */
  async welcome(enrollment: number, note = "") {
    const { data } = await api.post<{
      email: { status: string; to: string; error: string };
    }>("/teams-licences/welcome/", { enrollment, note });
    return data;
  },

  /** The welcome email as it would go, not sent. */
  async welcomePreview(enrollment: number, note = "") {
    const { data } = await api.post<{
      to: string;
      cc: string[];
      subject: string;
      html: string;
    }>("/teams-licences/welcome-preview/", { enrollment, note });
    return data;
  },

  async edit(id: number, payload: EditLicencePayload) {
    const { data } = await api.post<ApiTeamsLicence>(
      `/teams-licences/${id}/edit/`,
      payload,
    );
    return data;
  },

  async password(id: number) {
    const { data } = await api.get<{ password: string }>(
      `/teams-licences/${id}/password/`,
    );
    return data.password;
  },

  /** Students in a batch with no licence. */
  async students(search = "") {
    const { data } = await api.get<ApiTeamsStudentOption[]>(
      "/teams-licences/students/",
      {
        params: search ? { search } : undefined,
      },
    );
    return data;
  },

  async free(id: number, reason: string) {
    const { data } = await api.post<ApiTeamsLicence>(
      `/teams-licences/${id}/free/`,
      { reason },
    );
    return data;
  },
};
