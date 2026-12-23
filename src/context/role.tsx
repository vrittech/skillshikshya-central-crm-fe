/**
 * What the signed-in person may do, as coarse UI capabilities. Each capability
 * follows the user's real Django permissions (see LIVE_PERMS).
 */

import { createContext, useCallback, useContext, useMemo } from "react";
import { useAuth } from "@/context/auth";

/** Capabilities the UI checks against. */
export type Capability =
  | "leads.view"
  | "leads.view.all" // see every lead vs. only assigned
  | "leads.create"
  | "leads.edit"
  | "leads.assign"
  | "leads.assign_self"
  | "leads.merge"
  | "leads.archive"
  | "leads.delete" // move to recycle bin
  | "leads.transfer" // move to another workspace
  | "leads.purge" // delete forever
  | "leads.log_activity"
  | "calls.log"
  | "notes.view"
  | "notes.add"
  | "followups.complete"
  | "followups.add"
  | "leads.import"
  | "leads.export"
  | "enrollment.create"
  | "enrollment.manage"
  | "certificates.issue_early"
  | "payment.record"
  | "payment.manage"
  | "money.adjust"
  | "reports.view"
  | "users.manage"
  | "minutes.top_up"
  | "settings.view"
  | "recycle_bin.view"
  | "agents.change"
  | "email.send"
  | "email.templates.add"
  | "email.templates.change"
  | "email.templates.delete"
  // Reading a page or a part of a record.
  | "followups.view"
  | "enquiries.view"
  | "calls.view"
  | "enrollment.view"
  | "payment.view"
  | "invoices.view"
  | "students.view"
  | "courses.view"
  | "minutes.view"
  | "batches.view"
  | "teams.view"
  | "email.templates.view"
  | "roles.view"
  // B2B: visits, trainings (with their payments and mentor costs) and mentors.
  | "visits.view"
  | "visits.add"
  | "visits.edit"
  | "visits.delete"
  | "trainings.view"
  | "trainings.add"
  | "trainings.edit"
  | "trainings.delete"
  | "mentors.view"
  | "mentors.add"
  | "mentors.edit"
  | "mentors.delete"
  // B2B: expenses (sponsorships, trips, fuel, software…).
  | "expenses.view"
  | "expenses.add"
  | "expenses.edit"
  | "expenses.delete"
  // OTJ: partners, their OTJ batches, members and partner payments.
  | "otj.partners.view"
  | "otj.partners.add"
  | "otj.partners.edit"
  | "otj.partners.delete"
  | "otj.batches.view"
  | "otj.batches.add"
  | "otj.batches.edit"
  | "otj.batches.delete"
  | "otj.members.view"
  | "otj.members.add"
  | "otj.members.edit"
  | "otj.members.delete"
  | "otj.payments.view"
  | "otj.payments.add"
  | "otj.payments.void";

/**
 * The server permission each capability follows. "staff" means staff
 * only; a list means any one of them. Keep in step with the backend's checks.
 */
const LIVE_PERMS: Record<Capability, string | string[]> = {
  "leads.view": "lead.view_lead",
  "leads.view.all": "lead.view_lead",
  "leads.create": "lead.add_lead",
  "leads.edit": "lead.change_lead",
  "leads.assign": "lead.change_lead",
  "leads.assign_self": "lead.assign_self",
  "leads.merge": "lead.change_lead",
  "leads.archive": "lead.change_lead",
  "leads.delete": "lead.delete_lead",
  "leads.transfer": "lead.transfer_lead",
  "leads.purge": "staff",
  "leads.log_activity": ["lead.add_leadcall", "lead.add_followup"],
  "calls.log": "lead.add_leadcall",
  "notes.view": "lead.view_leadactivity",
  "notes.add": "lead.add_leadactivity",
  "followups.complete": "lead.change_followup",
  "followups.add": "lead.add_followup",
  "leads.import": "lead.add_lead",
  "leads.export": "lead.export_lead",
  "enrollment.create": "lead.add_enrollment",
  "enrollment.manage": "lead.change_enrollment",
  "certificates.issue_early": "course.issue_early",
  "payment.record": "lead.add_payment",
  "payment.manage": "lead.change_payment",
  "money.adjust": "lead.add_adjustment",
  "reports.view": "lead.view_payment",
  "users.manage": "account.change_user",
  "minutes.top_up": "staff",
  "settings.view": "staff",
  "recycle_bin.view": "lead.delete_lead",
  "agents.change": "lead.change_sale_agent",
  "email.send": "lead.send_email",
  "email.templates.add": "lead.add_emailtemplate",
  "email.templates.change": "lead.change_emailtemplate",
  "email.templates.delete": "lead.delete_emailtemplate",
  "followups.view": "lead.view_followup",
  "enquiries.view": "lead.view_leadcourseinterest",
  "calls.view": "lead.view_leadcall",
  "enrollment.view": "lead.view_enrollment",
  "payment.view": "lead.view_payment",
  "invoices.view": "invoices.view_invoice",
  "students.view": "student.view_student",
  "courses.view": "course.view_course",
  // Call minutes are for people who log calls.
  "minutes.view": "lead.add_leadcall",
  "batches.view": "course.view_coursebatch",
  "teams.view": "lead.view_teamsaccount",
  "email.templates.view": "lead.view_emailtemplate",
  "roles.view": "staff",
  "visits.view": "lead.view_visit",
  "visits.add": "lead.add_visit",
  "visits.edit": "lead.change_visit",
  "visits.delete": "lead.delete_visit",
  "trainings.view": "lead.view_training",
  "trainings.add": "lead.add_training",
  // Payments received and mentor costs are part of the training.
  "trainings.edit": "lead.change_training",
  "trainings.delete": "lead.delete_training",
  "mentors.view": "lead.view_mentor",
  "mentors.add": "lead.add_mentor",
  "mentors.edit": "lead.change_mentor",
  "mentors.delete": "lead.delete_mentor",
  "expenses.view": "lead.view_expense",
  "expenses.add": "lead.add_expense",
  "expenses.edit": "lead.change_expense",
  "expenses.delete": "lead.delete_expense",
  "otj.partners.view": "otj.view_partner",
  "otj.partners.add": "otj.add_partner",
  "otj.partners.edit": "otj.change_partner",
  "otj.partners.delete": "otj.delete_partner",
  "otj.batches.view": "otj.view_otjbatch",
  "otj.batches.add": "otj.add_otjbatch",
  "otj.batches.edit": "otj.change_otjbatch",
  "otj.batches.delete": "otj.delete_otjbatch",
  "otj.members.view": "otj.view_otjmember",
  "otj.members.add": "otj.add_otjmember",
  // Assign / Not assigned also need lead.change_enrollment (enrollment.manage).
  "otj.members.edit": "otj.change_otjmember",
  "otj.members.delete": "otj.delete_otjmember",
  "otj.payments.view": "otj.view_otjpayment",
  "otj.payments.add": "otj.add_otjpayment",
  "otj.payments.void": "otj.change_otjpayment",
};

interface RoleState {
  can: (cap: Capability) => boolean;
  /** True when the user has every capability given. */
  canAll: (caps: Capability | Capability[]) => boolean;
}

const RoleContext = createContext<RoleState | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const { user, hasPerm } = useAuth();

  const can = useCallback(
    (cap: Capability) => {
      const need = LIVE_PERMS[cap];
      if (need === "staff") return !!user?.is_staff;
      return (Array.isArray(need) ? need : [need]).some(hasPerm);
    },
    [user, hasPerm],
  );

  const canAll = useCallback(
    (caps: Capability | Capability[]) => (Array.isArray(caps) ? caps : [caps]).every(can),
    [can],
  );

  const value = useMemo<RoleState>(() => ({ can, canAll }), [can, canAll]);

  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole must be used within RoleProvider");
  return ctx;
}
