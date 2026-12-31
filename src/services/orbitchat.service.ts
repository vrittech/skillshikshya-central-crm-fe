import { api } from "@/lib/api";
import type {
  OrbitChatCheckResult,
  OrbitChatSettings,
  OrbitChatSettingsForm,
  OrbitChatTestResult,
} from "@/types/orbitchat";

const URL = "/settings/orbitchat/";

/** Settings › Orbit chat — needs the page's settings right. */
export const orbitchatService = {
  async get() {
    const { data } = await api.get<OrbitChatSettings>(URL);
    return data;
  },

  async save(payload: OrbitChatSettingsForm) {
    const { data } = await api.put<OrbitChatSettings>(URL, payload);
    return data;
  },

  async remove() {
    const { data } = await api.delete<OrbitChatSettings>(URL);
    return data;
  },

  /** Signs in with the account as typed (blank fields use the saved ones) and reads the newest contacts. */
  async test(payload: Pick<OrbitChatSettingsForm, "email" | "password">) {
    const { data } = await api.post<OrbitChatTestResult>(`${URL}test/`, payload, { timeout: 60_000 });
    return data;
  },

  /** On imports contacts made from now on; off stops it. */
  async setSwitch(on: boolean) {
    const url = `${URL}switch/`;
    const { data } = on ? await api.post<OrbitChatSettings>(url) : await api.delete<OrbitChatSettings>(url);
    return data;
  },

  async checkNow() {
    const { data } = await api.post<OrbitChatCheckResult>(`${URL}check-now/`, undefined, { timeout: 120_000 });
    return data;
  },
};
