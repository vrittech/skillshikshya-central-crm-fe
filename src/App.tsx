import { Navigate, Route, Routes } from "react-router-dom";
import { AppLayout } from "@/components/layout/app-layout";
import { RequireCaps, RequirePerm } from "@/components/no-access";
import { RoleProvider } from "@/context/role";
import { WorkspaceProvider } from "@/context/workspace";
import AgentsPage from "@/pages/agents";
import BatchProfitPage from "@/pages/batch-profit";
import CallsPage from "@/pages/calls";
import OnlineCounselingPage from "@/pages/online-counseling";
import PhysicalCounsellingPage from "@/pages/physical-counselling";
import EnquiriesReportPage from "@/pages/enquiries";
import BatchesPage from "@/pages/batches";
import BatchDetailPage from "@/pages/batches/batch-detail";
import CourseBatchesPage from "@/pages/batches/course-batches";
import CertificatesPage from "@/pages/certificates";
import CallMinutesPage from "@/pages/call-minutes";
import NotFoundPage from "@/pages/not-found";
import OtjPage from "@/pages/otj";
import OtjBatchPage from "@/pages/otj/otj-batch-detail";
import OtjPartnerPage from "@/pages/otj/partner-detail";
import CoursesPage from "@/pages/courses";
import DuesPage from "@/pages/dues";
import OpenEnrollment from "@/pages/enrollments/open-enrollment";
import FollowUpsPage from "@/pages/follow-ups";
import InvoicesPage from "@/pages/invoices";
import LedgerPage from "@/pages/ledger";
import PaymentsPage from "@/pages/payments";
import PaymentCorrectionsPage from "@/pages/payments/payment-changes";
import LeadFormPage from "@/pages/leads/lead-form";
import { HomeRoute, LeadDetailRoute, LeadsRoute } from "@/pages/organizations/by-workspace";
import ExpensesPage from "@/pages/expenses";
import MentorsPage from "@/pages/mentors";
import RefundsPage from "@/pages/refunds";
import RefundCasePage from "@/pages/refunds/refund-case";
import TasksPage from "@/pages/tasks";
import MoneyPage from "@/pages/money";
import TrainingsPage from "@/pages/trainings";
import VisitsPage from "@/pages/visits";
import RecycleBinPage from "@/pages/leads/recycle-bin";
import EmailTemplatesPage from "@/pages/email-templates";
import LoginPage from "@/pages/login";
import ReportsPage from "@/pages/reports";
import ResetPasswordPage from "@/pages/reset-password";
import AcceptInvitePage from "@/pages/accept-invite";
import CertificateCheckPage from "@/pages/certificate-check";
import FeesPage from "@/pages/fees";
import RolesPage from "@/pages/roles";
import SettingsPage from "@/pages/settings";
import SendsPage from "@/pages/sends";
import CertificateTemplatesPage from "@/pages/certificates/templates";
import StudentsPage from "@/pages/students";
import TeamsPage from "@/pages/teams";
import UsersPage from "@/pages/users";

export default function App() {
  return (
    <RoleProvider>
      <WorkspaceProvider>
        <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
        {/* The student's fee page, from the link in their emails: no sign in. */}
        <Route path="/fees/:code" element={<FeesPage />} />
        {/* The certificate check, from the link on the certificate: no sign in. */}
        <Route path="/certificates/:number" element={<CertificateCheckPage />} />
        <Route element={<AppLayout />}>
          <Route path="/" element={<HomeRoute />} />

          {/* Leads */}
          <Route path="/leads" element={<RequireCaps caps="leads.view"><LeadsRoute /></RequireCaps>} />
          <Route path="/leads/new" element={<LeadFormPage />} />
          <Route path="/leads/recycle-bin" element={<RequireCaps caps="leads.delete"><RecycleBinPage /></RequireCaps>} />
          <Route path="/email-templates" element={<RequireCaps caps="email.templates.page"><EmailTemplatesPage /></RequireCaps>} />
          <Route path="/leads/email-templates" element={<Navigate to="/email-templates" replace />} />
          <Route path="/ledger" element={<RequireCaps caps="leads.view"><LedgerPage /></RequireCaps>} />
          {/* B2B */}
          <Route path="/visits" element={<RequireCaps caps="visits.view"><VisitsPage /></RequireCaps>} />
          <Route path="/trainings" element={<RequireCaps caps="trainings.view"><TrainingsPage /></RequireCaps>} />
          <Route path="/mentors" element={<RequireCaps caps="mentors.page"><MentorsPage /></RequireCaps>} />
          {/* No rights guard: the person a case is given to sees it without a refund right; the server filters. */}
          <Route path="/refunds" element={<RefundsPage />} />
          <Route path="/refunds/:id" element={<RefundCasePage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/expenses" element={<RequireCaps caps="expenses.view"><ExpensesPage /></RequireCaps>} />
          <Route path="/money" element={<RequireCaps caps="trainings.view"><MoneyPage /></RequireCaps>} />
          <Route path="/leads/:id" element={<RequireCaps caps="leads.view"><LeadDetailRoute /></RequireCaps>} />
          <Route path="/leads/:id/edit" element={<RequireCaps caps="leads.view"><LeadFormPage /></RequireCaps>} />

          {/* Institute modules (live backend) */}
          <Route path="/students" element={<RequireCaps caps="students.view"><StudentsPage /></RequireCaps>} />

          {/* Planned lead-ops modules — navigation ready, pages pending */}
          <Route path="/follow-ups" element={<RequireCaps caps="followups.view"><FollowUpsPage /></RequireCaps>} />
          <Route path="/enrollments" element={<Navigate to="/students" replace />} />
          <Route path="/enrollments/:id" element={<RequireCaps caps="leads.view"><OpenEnrollment /></RequireCaps>} />
          <Route path="/payments" element={<RequireCaps caps="payment.view"><PaymentsPage /></RequireCaps>} />
          <Route
            path="/payment-corrections"
            element={
              <RequirePerm perm="lead.approve_paymentchangerequest">
                <PaymentCorrectionsPage />
              </RequirePerm>
            }
          />
          <Route path="/invoices" element={<RequireCaps caps="invoices.view"><InvoicesPage /></RequireCaps>} />
          <Route path="/dues" element={<RequireCaps caps="reports.view"><DuesPage /></RequireCaps>} />
          <Route path="/batch-profit" element={<RequireCaps caps="reports.view"><BatchProfitPage /></RequireCaps>} />
          <Route path="/counselor-report" element={<RequireCaps caps={["enrollment.view", "enrollment.manage"]}><AgentsPage /></RequireCaps>} />
          <Route path="/counselorreport" element={<Navigate to="/counselor-report" replace />} />
          <Route path="/agents" element={<Navigate to="/counselor-report" replace />} />
          <Route path="/enquiries" element={<RequireCaps caps={["reports.view", "leads.view"]}><EnquiriesReportPage /></RequireCaps>} />
          <Route path="/teams" element={<RequireCaps caps="teams.view"><TeamsPage /></RequireCaps>} />
          <Route path="/reports" element={<RequireCaps caps={["reports.view", "leads.view"]}><ReportsPage /></RequireCaps>} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/certificate-templates" element={<CertificateTemplatesPage />} />

          {/* Existing API-wired modules */}
          <Route path="/courses" element={<RequireCaps caps="courses.view"><CoursesPage /></RequireCaps>} />
          <Route path="/batches" element={<BatchesPage defaultTab="course-batches" />} />
          <Route path="/batches/shifts" element={<BatchesPage defaultTab="slots" />} />
          <Route path="/batches/slots" element={<Navigate to="/batches/shifts" replace />} />
          <Route path="/batches/course/:courseId" element={<RequireCaps caps="batches.view"><CourseBatchesPage /></RequireCaps>} />
          <Route path="/batches/:id" element={<RequireCaps caps="batches.view"><BatchDetailPage /></RequireCaps>} />
          <Route path="/otj" element={<RequireCaps caps="otj.partners.view"><OtjPage /></RequireCaps>} />
          <Route path="/otj/partners/:id" element={<RequireCaps caps="otj.partners.view"><OtjPartnerPage /></RequireCaps>} />
          <Route path="/otj/batches/:id" element={<RequireCaps caps="otj.batches.view"><OtjBatchPage /></RequireCaps>} />
          <Route path="/certificates" element={<RequireCaps caps="enrollment.view"><CertificatesPage /></RequireCaps>} />
          <Route path="/courses/batches" element={<Navigate to="/batches/shifts" replace />} />
          <Route path="/courses/course-batches" element={<Navigate to="/batches" replace />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/roles" element={<RequireCaps caps="roles.view"><RolesPage /></RequireCaps>} />
          <Route path="/calls" element={<RequireCaps caps="calls.view"><CallsPage /></RequireCaps>} />
          <Route path="/physical-counselling" element={<RequireCaps caps="leads.view"><PhysicalCounsellingPage /></RequireCaps>} />
          <Route path="/online-counseling" element={<RequireCaps caps="leads.view"><OnlineCounselingPage /></RequireCaps>} />
          <Route path="/call-minutes" element={<RequireCaps caps="minutes.page"><CallMinutesPage /></RequireCaps>} />
          <Route path="/sends" element={<RequireCaps caps="leads.view"><SendsPage /></RequireCaps>} />
          <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </WorkspaceProvider>
    </RoleProvider>
  );
}
