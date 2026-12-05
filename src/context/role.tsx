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
  | "leads.merge"
  | "leads.archive"
  | "leads.delete" // move to recycle bin
  | "leads.purge" // delete forever
  | "leads.log_activity"
  | "notes.view"
  | "notes.add"
  | "followups.complete"
  | "followups.add"
  | "leads.import"
  | "enrollment.create"
  | "enrollment.manage"
  | "payment.record"
  | "payment.manage"
  | "money.adjust"
  | "reports.view"
  | "users.manage"
  | "minutes.top_up"
  | "settings.view"
  | "recycle_bin.view"
  | "agents.change"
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
  | "roles.view";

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
  "leads.merge": "lead.change_lead",
  "leads.archive": "lead.change_lead",
  "leads.delete": "lead.delete_lead",
  "leads.purge": "staff",
  "leads.log_activity": ["lead.add_leadcall", "lead.add_followup"],
  "notes.view": "lead.view_leadactivity",
  "notes.add": "lead.add_leadactivity",
  "followups.complete": "lead.change_followup",
  "followups.add": "lead.add_followup",
  "leads.import": "lead.add_lead",
  "enrollment.create": "lead.add_enrollment",
  "enrollment.manage": "lead.change_enrollment",
  "payment.record": "lead.add_payment",
  "payment.manage": "lead.change_payment",
  "money.adjust": "lead.add_adjustment",
  "reports.view": "lead.view_payment",
  "users.manage": "account.change_user",
  "minutes.top_up": "staff",
  "settings.view": "staff",
  "recycle_bin.view": "lead.delete_lead",
  "agents.change": "lead.change_sale_agent",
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
  "roles.view": "staff",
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
