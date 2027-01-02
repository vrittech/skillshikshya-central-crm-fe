import {
  Armchair,
  Award,
  BookOpen,
  BookText,
  Building2,
  CalendarClock,
  CreditCard,
  FileBadge,
  FilePenLine,
  FileText,
  Funnel,
  GraduationCap,
  Handshake,
  Laptop,
  Layers,
  ListTodo,
  LayoutDashboard,
  MapPin,
  Mail,
  PhoneCall,
  PiggyBank,
  Presentation,
  Receipt,
  Send,
  Settings,
  ShieldCheck,
  Timer,
  TrendingUp,
  UserRound,
  Users,
  Video,
  Undo2,
  Wallet,
} from "lucide-react";
import type { Capability } from "@/context/role";
import { REFUND_PERMS } from "@/hooks/use-refunds";

export interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  /** When set, the item is hidden unless the user has this capability (or all of a list). */
  cap?: Capability | Capability[];
  /** When set, the item is hidden unless the user has one of these Django rights (user_permissions). */
  anyPerm?: string[];
  /** Also shown when this flag is on, whatever the rights (e.g. someone with refund cases given to them). */
  orWhen?: NavFlag;
  /** Pages under this link that have a link of their own, so this one is not shown as open there. */
  except?: string[];
  /**
   * A count beside the link: "tasks" = my overdue and due-today tasks;
   * "paymentCorrections" = payment corrections waiting for my approval.
   */
  badge?: "tasks" | "paymentCorrections";
}

/** The four rights on certificate templates; any one opens the page. */
export const CERTIFICATE_TEMPLATE_PERMS = [
  "course.view_certificatetemplate",
  "course.add_certificatetemplate",
  "course.change_certificatetemplate",
  "course.delete_certificatetemplate",
];

/** Things besides rights that can show a link. */
export type NavFlag = "myRefunds";

/** Whether a link shows for this user: by their rights, or a flag the link names. */
export function navItemVisible(
  item: NavItem,
  canAll: (cap: Capability | Capability[]) => boolean,
  hasPerm: (codename: string) => boolean,
  flags: Partial<Record<NavFlag, boolean>> = {},
) {
  if (item.orWhen && flags[item.orWhen]) return true;
  if (item.cap && !canAll(item.cap)) return false;
  return !item.anyPerm || item.anyPerm.some(hasPerm);
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Grouped like Orbit: a small group label, then its links. */
export const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, end: true }],
  },
  {
    label: "Sales",
    items: [
      { to: "/leads", label: "Leads", icon: UserRound, cap: "leads.view" },
      { to: "/ledger", label: "Ledger", icon: BookText, cap: "leads.view" },
      { to: "/follow-ups", label: "Follow-ups", icon: CalendarClock, cap: "followups.view" },
      { to: "/physical-counselling", label: "Physical counselling", icon: Armchair, cap: "leads.view" },
      { to: "/online-counseling", label: "Online counseling", icon: Video, cap: "leads.view" },
      { to: "/calls", label: "Calls", icon: PhoneCall, cap: "calls.view" },
    ],
  },
  {
    label: "Students",
    items: [
      { to: "/students", label: "Students", icon: GraduationCap, cap: "students.view" },
      { to: "/batches", label: "Batches", icon: Layers },
      { to: "/otj", label: "OTJ", icon: Building2, cap: "otj.partners.view" },
      { to: "/certificates", label: "Certificates", icon: Award, cap: "enrollment.view" },
      { to: "/teams", label: "Teams licences", icon: Laptop, cap: "teams.view" },
    ],
  },
  {
    label: "Money",
    items: [
      { to: "/payments", label: "Payments", icon: CreditCard, cap: ["payment.record", "payment.view"] },
      {
        to: "/payment-corrections",
        label: "Payment corrections",
        icon: FilePenLine,
        anyPerm: ["lead.approve_paymentchangerequest"],
        badge: "paymentCorrections",
      },
      { to: "/invoices", label: "Invoices", icon: FileText, cap: ["payment.record", "invoices.view"] },
      { to: "/dues", label: "Dues", icon: Wallet, cap: "reports.view" },
      { to: "/batch-profit", label: "Batch profit", icon: PiggyBank, cap: "reports.view" },
      { to: "/mentors", label: "Mentors", icon: Handshake, cap: "mentors.page" },
      // Any refund right, or cases given to me.
      { to: "/refunds", label: "Refunds", icon: Undo2, anyPerm: REFUND_PERMS, orWhen: "myRefunds" },
    ],
  },
  {
    label: "Reports",
    items: [
      { to: "/reports", label: "Reports", icon: TrendingUp, cap: ["reports.view", "leads.view"] },
      { to: "/counselor-report", label: "Counselor report", icon: Handshake, cap: ["enrollment.view", "enrollment.manage"] },
      { to: "/enquiries", label: "Enquiries", icon: Funnel, cap: ["reports.view", "leads.view"] },
      { to: "/call-minutes", label: "Call minutes", icon: Timer, cap: "minutes.page" },
    ],
  },
  {
    label: "Setup",
    items: [
      { to: "/courses", label: "Courses", icon: BookOpen, cap: "courses.view" },
      { to: "/email-templates", label: "Email templates", icon: Mail, cap: "email.templates.page" },
      // Every bulk Email, SMS and WhatsApp, and who got it.
      { to: "/sends", label: "Sends", icon: Send, cap: "leads.view" },
      { to: "/users", label: "Users", icon: Users, cap: "users.view" },
      { to: "/roles", label: "Roles & permissions", icon: ShieldCheck, cap: "roles.view" },
      { to: "/settings", label: "Settings", icon: Settings, cap: "settings.view" },
      {
        to: "/certificate-templates",
        label: "Certificate templates",
        icon: FileBadge,
        anyPerm: CERTIFICATE_TEMPLATE_PERMS,
      },
    ],
  },
];

/** The B2B workspace: organizations instead of students, batches and fees. */
export const b2bNavGroups: NavGroup[] = [
  {
    label: "Sales",
    items: [
      { to: "/leads", label: "Organizations", icon: Building2, cap: "leads.view" },
      { to: "/visits", label: "Visits", icon: MapPin, cap: "visits.view" },
      { to: "/follow-ups", label: "Follow-ups", icon: CalendarClock, cap: "followups.view" },
      { to: "/calls", label: "Calls", icon: PhoneCall, cap: "calls.view" },
      { to: "/call-minutes", label: "Call minutes", icon: Timer, cap: "minutes.page" },
    ],
  },
  {
    label: "Money",
    items: [
      { to: "/money", label: "Money", icon: Wallet, cap: "trainings.view" },
      { to: "/trainings", label: "Trainings", icon: Presentation, cap: "trainings.view" },
      { to: "/mentors", label: "Mentors", icon: Handshake, cap: "mentors.view" },
      { to: "/expenses", label: "Expenses", icon: Receipt, cap: "expenses.view" },
    ],
  },
  {
    label: "Setup",
    items: [
      { to: "/email-templates", label: "Email templates", icon: Mail, cap: "email.templates.page" },
      // Every bulk Email, SMS and WhatsApp, and who got it.
      { to: "/sends", label: "Sends", icon: Send, cap: "leads.view" },
      { to: "/users", label: "Users", icon: Users, cap: "users.view" },
      { to: "/roles", label: "Roles & permissions", icon: ShieldCheck, cap: "roles.view" },
      { to: "/settings", label: "Settings", icon: Settings, cap: "settings.view" },
    ],
  },
];

/** Bucket list: the same tasks in every workspace, so the same link everywhere. */
export const bucketListItem: NavItem = { to: "/tasks", label: "Bucket list", icon: ListTodo, badge: "tasks" };

/** The links for the open workspace, with Bucket list at the top of every one. */
export function navGroupsFor(isB2B: boolean): NavGroup[] {
  const groups = isB2B ? b2bNavGroups : navGroups;
  if (isB2B) return [{ label: "Overview", items: [bucketListItem] }, ...groups];
  return groups.map((g, i) => (i === 0 ? { ...g, items: [...g.items, bucketListItem] } : g));
}
