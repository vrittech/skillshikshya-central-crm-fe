import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  LeadExportRow,
  LeadExportSettings,
  MessagingSettings,
  MessagingSettingsForm,
  MessagingTestBody,
  MessagingTestResult,
  EmailSettings,
  EmailSettingsForm,
  EmailTestResult,
  FonepaySettings,
  FonepaySettingsForm,
  OrganisationSettings,
  OrganisationSettingsForm,
  StorageSettings,
  StorageSettingsForm,
  StorageTestResult,
  TidyCalSettings,
  TidyCalSettingsForm,
  TidyCalTestResult,
} from "@/types/system-settings";

/** Cloud storage (R2) and Email (SMTP) settings — needs the page's settings right. */
export const systemSettingsService = {
  async getStorage() {
    const { data } = await api.get<StorageSettings>("/settings/storage/");
    return data;
  },

  async saveStorage(payload: StorageSettingsForm) {
    const { data } = await api.put<StorageSettings>("/settings/storage/", payload);
    return data;
  },

  /** Uploads a 1 KB file with the form values (unsaved is fine), reads it back and deletes it. */
  async testStorage(payload: StorageSettingsForm) {
    const { data } = await api.post<StorageTestResult>("/settings/storage/test/", payload, {
      timeout: 120_000,
    });
    return data;
  },

  async getEmail() {
    const { data } = await api.get<EmailSettings>("/settings/email/");
    return data;
  },

  async saveEmail(payload: EmailSettingsForm) {
    const { data } = await api.put<EmailSettings>("/settings/email/", payload);
    return data;
  },

  /** Sends one test email with the form values (unsaved is fine). */
  async sendTestEmail(payload: EmailSettingsForm & { to: string }) {
    const { data } = await api.post<EmailTestResult>("/settings/email/test/", payload, {
      timeout: 60_000,
    });
    return data;
  },

  /** SMS (Easy Service) and WhatsApp (Branding Beam) accounts. Blank fields use the server's .env. */
  async getMessaging() {
    const { data } = await api.get<MessagingSettings>("/settings/messaging/");
    return data;
  },

  async saveMessaging(payload: MessagingSettingsForm) {
    const { data } = await api.put<MessagingSettings>("/settings/messaging/", payload);
    return data;
  },

  /** Sends one real (charged) message with the card's form, unsaved. The provider can take ~35 s. */
  async testMessaging(payload: MessagingTestBody) {
    const { data } = await api.post<MessagingTestResult>("/settings/messaging/test/", payload, {
      timeout: 60_000,
    });
    return data;
  },

  async getOrganisation() {
    const { data } = await api.get<OrganisationSettings>("/settings/organisation/");
    return data;
  },

  async saveOrganisation(payload: OrganisationSettingsForm) {
    const { data } = await api.put<OrganisationSettings>("/settings/organisation/", payload);
    return data;
  },

  async getLeadExportSettings() {
    const { data } = await api.get<LeadExportSettings>("/settings/lead-exports/");
    return data;
  },

  async saveLeadExportSettings(notify_admins: boolean) {
    const { data } = await api.put<LeadExportSettings>("/settings/lead-exports/", { notify_admins });
    return data;
  },

  async listLeadExports(page: number, pageSize: number) {
    const { data } = await api.get<Paginated<LeadExportRow>>("/lead-exports/", {
      params: { page, page_size: pageSize },
    });
    return data;
  },

  async getTidyCal() {
    const { data } = await api.get<TidyCalSettings>("/settings/tidycal/");
    return data;
  },

  async saveTidyCal(payload: TidyCalSettingsForm) {
    const { data } = await api.put<TidyCalSettings>("/settings/tidycal/", payload);
    return data;
  },

  async removeTidyCal() {
    const { data } = await api.delete<TidyCalSettings>("/settings/tidycal/");
    return data;
  },

  /** Live updates on (adds a TidyCal webhook) or off (removes it). */
  async setTidyCalLiveUpdates(on: boolean) {
    const url = "/settings/tidycal/live-updates/";
    const { data } = on ? await api.post<TidyCalSettings>(url) : await api.delete<TidyCalSettings>(url);
    return data;
  },

  async getFonepay() {
    const { data } = await api.get<FonepaySettings>("/settings/fonepay/");
    return data;
  },

  async saveFonepay(payload: FonepaySettingsForm) {
    const { data } = await api.put<FonepaySettings>("/settings/fonepay/", payload);
    return data;
  },

  async removeFonepay() {
    const { data } = await api.delete<FonepaySettings>("/settings/fonepay/");
    return data;
  },

  /** Asks TidyCal who the token belongs to (the typed token, unsaved, or the one in use). */
  async testTidyCal(payload: TidyCalSettingsForm) {
    const { data } = await api.post<TidyCalTestResult>("/settings/tidycal/test/", payload, {
      timeout: 60_000,
    });
    return data;
  },
};
