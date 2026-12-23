import { buildCustomDataPayload } from "@/data/lead-adapters";
import type { JoinType } from "@/types";
import type { ApiLeadPayload } from "@/types/leads-api";
import type { EducationLevel, LeadCustomData, LearningMode, Shift } from "@/types/leads";

/** The lead form's fields, as typed (ids as strings, "" for none). */
export interface LeadFormState {
  full_name: string;
  username: string;
  phone: string;
  secondary_phone: string;
  email: string;
  address: string;
  notes: string;
  expected_revenue: string;
  source: string;
  campaign: string;
  status: string;
  priority: string;
  assigned_counselor: string;
  primary_course: string;
  additional_courses: string[];
  province: string;
  city: string;
  landmark: string;
  heard_from: string;
  visited_office: boolean;
  cd_learning_mode: string;
  cd_shift: string;
  cd_has_laptop: string;
  cd_education: string;
  cd_institution: string;
  /** Joins as Normal, JRP or OTJ. */
  join_type: JoinType;
  /** OTJ: the OTJ batch to add the lead to after saving ("" = none). */
  otj_batch: string;
}

export const EMPTY_LEAD_FORM: LeadFormState = {
  full_name: "",
  username: "",
  phone: "",
  secondary_phone: "",
  email: "",
  address: "",
  notes: "",
  expected_revenue: "",
  source: "",
  campaign: "",
  status: "",
  priority: "",
  assigned_counselor: "",
  primary_course: "",
  additional_courses: [],
  province: "",
  city: "",
  landmark: "",
  heard_from: "",
  visited_office: false,
  cd_learning_mode: "",
  cd_shift: "",
  cd_has_laptop: "",
  cd_education: "",
  cd_institution: "",
  join_type: "normal",
  otj_batch: "",
};

/**
 * Router state for /leads/new: fields to start the form with (Online counseling
 * bookings, the New lead dialog) and the names of the picked course and source,
 * so they show even when they are not on the first page of options.
 */
export interface NewLeadState {
  prefill?: Partial<LeadFormState>;
  prefillLabels?: { course?: string; source?: string };
}

/** Name, username and phone are each optional, but one is needed. */
export function hasContact(form: Pick<LeadFormState, "full_name" | "username" | "phone">): boolean {
  return !!(form.full_name.trim() || form.username.trim() || form.phone.trim());
}

/** The create / update body for the lead form's fields. */
export function leadPayloadOf(form: LeadFormState): ApiLeadPayload {
  const num = (v: string) => (v ? Number(v) : null);
  const customData: LeadCustomData = {
    preferredLearningMode: (form.cd_learning_mode as LearningMode) || undefined,
    preferredShift: (form.cd_shift as Shift) || undefined,
    hasLaptop: form.cd_has_laptop === "yes" ? true : form.cd_has_laptop === "no" ? false : undefined,
    educationLevel: (form.cd_education as EducationLevel) || undefined,
    institutionName: form.cd_institution.trim() || undefined,
  };

  return {
    full_name: form.full_name.trim(),
    username: form.username.trim() || null,
    phone: form.phone.trim() || null,
    secondary_phone: form.secondary_phone.trim() || null,
    email: form.email.trim() || null,
    address: form.address.trim() || null,
    notes: form.notes.trim() || null,
    expected_revenue: form.expected_revenue.trim() || null,
    source: num(form.source),
    campaign: num(form.campaign),
    status: num(form.status),
    priority: num(form.priority),
    assigned_counselor: num(form.assigned_counselor),
    primary_course: num(form.primary_course),
    province: num(form.province),
    city: num(form.city),
    landmark: form.landmark.trim() || null,
    heard_from: form.heard_from.trim() || null,
    visited_office: form.visited_office,
    join_type: form.join_type,
    custom_data: buildCustomDataPayload(customData),
  };
}
