import { Navigate } from "react-router-dom";
import { useWorkspace } from "@/context/workspace";
import DashboardPage from "@/pages/dashboard";
import LeadsPage from "@/pages/leads";
import LeadDetailPage from "@/pages/leads/lead-detail";
import OrganizationsPage from ".";
import OrganizationDetailPage from "./organization-detail";

/* The B2B workspace has its own lead screens: one lead is one organization. */

export function HomeRoute() {
  const { isB2B } = useWorkspace();
  return isB2B ? <Navigate to="/leads" replace /> : <DashboardPage />;
}

export function LeadsRoute() {
  const { isB2B } = useWorkspace();
  return isB2B ? <OrganizationsPage /> : <LeadsPage />;
}

export function LeadDetailRoute() {
  const { isB2B } = useWorkspace();
  return isB2B ? <OrganizationDetailPage /> : <LeadDetailPage />;
}
