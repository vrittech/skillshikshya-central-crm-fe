import type { SettingsSource } from "@/types/system-settings";

/** Settings › Orbit chat: new chat contacts with a phone number become leads. */
export interface OrbitChatSettings {
  source: SettingsSource;
  /** The email and password are saved. */
  ready: boolean;
  email: string;
  password_set: boolean;
  /** Where new leads go (the website leads' branch until one is saved). */
  branch: { id: number; name: string } | null;
  is_enabled: boolean;
  /** When the switch was turned on: older contacts are never imported. */
  sync_from: string | null;
  last_run_at: string | null;
  /** Why the last run failed, or "". */
  last_error: string;
  /** Leads made from Orbit chat contacts so far. */
  leads_made: number;
  updated_at: string | null;
  updated_by_name: string;
}

/** A blank password keeps the saved one. */
export interface OrbitChatSettingsForm {
  email: string;
  password: string;
  branch_id: number | null;
}

export interface OrbitChatTestResult {
  ok: boolean;
  ms: number;
  error: string | null;
  /** All contacts, when Orbit chat says. */
  total: number | null;
  /** How many of the newest contacts were read, and how many of them have a phone number. */
  latest: number;
  with_phone: number;
}

export interface OrbitChatCheckResult {
  result: {
    status: "ok" | "error";
    error?: string;
    created: number;
    matched: number;
    no_phone: number;
  };
  settings: OrbitChatSettings;
}
