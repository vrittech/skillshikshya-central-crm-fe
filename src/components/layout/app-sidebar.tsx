import {
  BookOpen,
  CalendarClock,
  ChevronDown,
  CreditCard,
  FileText,
  Funnel,
  GraduationCap,
  Handshake,
  KeyRound,
  Laptop,
  Layers,
  LayoutDashboard,
  LogOut,
  PhoneCall,
  PiggyBank,
  Settings,
  ShieldCheck,
  TextAlignStart,
  Timer,
  TrendingUp,
  UserRound,
  Users,
  Video,
  Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ChangePasswordDialog } from "@/components/layout/change-password-dialog";
import { Logo } from "@/components/layout/logo";
import { WorkspaceSwitcher } from "@/components/layout/workspace-switcher";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/context/auth";
import { useRole, type Capability } from "@/context/role";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  /** When set, the item is hidden unless the user has this capability (or all of a list). */
  cap?: Capability | Capability[];
  staffOnly?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Grouped like Orbit: a small group label, then its links. */
const navGroups: NavGroup[] = [
  {
    label: "Overview",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, end: true }],
  },
  {
    label: "Sales",
    items: [
      { to: "/leads", label: "Leads", icon: UserRound, cap: "leads.view" },
      { to: "/follow-ups", label: "Follow-ups", icon: CalendarClock, cap: "followups.view" },
      { to: "/online-counseling", label: "Online counseling", icon: Video, cap: "leads.view" },
      { to: "/calls", label: "Calls", icon: PhoneCall, cap: "calls.view" },
    ],
  },
  {
    label: "Students",
    items: [
      { to: "/enrollments", label: "Enrollments", icon: GraduationCap, cap: "enrollment.view" },
      { to: "/students", label: "Students", icon: GraduationCap, cap: "students.view" },
      { to: "/batches", label: "Batches", icon: Layers },
      { to: "/teams", label: "Teams licences", icon: Laptop, cap: "teams.view" },
    ],
  },
  {
    label: "Money",
    items: [
      { to: "/payments", label: "Payments", icon: CreditCard, cap: ["payment.record", "payment.view"] },
      { to: "/invoices", label: "Invoices", icon: FileText, cap: ["payment.record", "invoices.view"] },
      { to: "/dues", label: "Dues", icon: Wallet, cap: "reports.view" },
      { to: "/batch-profit", label: "Batch profit", icon: PiggyBank, cap: "reports.view" },
    ],
  },
  {
    label: "Reports",
    items: [
      { to: "/reports", label: "Reports", icon: TrendingUp, cap: ["reports.view", "leads.view"] },
      { to: "/counselor-report", label: "Counselor report", icon: Handshake, cap: ["enrollment.view", "enrollment.manage"] },
      { to: "/enquiries", label: "Enquiries", icon: Funnel, cap: ["reports.view", "leads.view"] },
      { to: "/call-minutes", label: "Call minutes", icon: Timer, cap: "minutes.view" },
    ],
  },
  {
    label: "Setup",
    items: [
      { to: "/courses", label: "Courses", icon: BookOpen, cap: "courses.view" },
      { to: "/users", label: "Users", icon: Users, cap: "users.manage" },
      { to: "/roles", label: "Roles & permissions", icon: ShieldCheck, cap: "users.manage", staffOnly: true },
      { to: "/settings", label: "Settings", icon: Settings, cap: "settings.view", staffOnly: true },
    ],
  },
];

const COLLAPSE_KEY = "scc.sidebar.collapsed";

export function AppSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const { canAll } = useRole();
  const [collapsed, setCollapsed] = useState<boolean>(
    () => typeof window !== "undefined" && window.localStorage.getItem(COLLAPSE_KEY) === "1",
  );

  useEffect(() => {
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  // Links follow the user's permissions; some are staff only.
  const visible = (item: NavItem) => (!item.staffOnly || !!user?.is_staff) && (!item.cap || canAll(item.cap));
  const groups = navGroups
    .map((group) => ({ ...group, items: group.items.filter(visible) }))
    .filter((group) => group.items.length > 0);

  // Collapsing only applies from tablet up; the phone drawer is always full width.
  const hideWhenCollapsed = collapsed ? "md:hidden" : "";

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/10 backdrop-blur-xs md:hidden" aria-hidden onClick={onClose} />}
      <aside
        className={cn(
          "bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-neutral-200 transition-[transform,width] duration-200 md:static md:translate-x-0",
          collapsed ? "md:w-[68px]" : "md:w-64",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className={cn("flex h-[70px] shrink-0 items-center justify-between gap-2 px-5", collapsed && "md:justify-center md:px-0")}>
          {collapsed ? (
            <>
              <Logo className="md:hidden" />
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                className="hover:bg-muted hidden rounded-md p-1.5 md:flex"
                aria-label="Expand sidebar"
                title="Expand sidebar"
              >
                <Logo markOnly />
              </button>
            </>
          ) : (
            <>
              <Logo />
              <Button
                variant="ghost"
                size="icon"
                className="hidden md:inline-flex"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <TextAlignStart />
              </Button>
            </>
          )}
        </div>

        <div className={cn("shrink-0 px-3 pb-2 empty:hidden", collapsed && "md:px-2")}>
          <WorkspaceSwitcher collapsed={collapsed} hideWhenCollapsed={hideWhenCollapsed} onPicked={onClose} />
        </div>

        <nav className={cn("flex-1 overflow-y-auto px-3 pb-4", collapsed && "md:px-2")}>
          {groups.map((group, index) => (
            <div key={group.label} className="py-2">
              <p className={cn("flex h-8 items-center px-2 text-xs font-medium text-neutral-500", hideWhenCollapsed)}>
                {group.label}
              </p>
              {collapsed && index > 0 && <div className="mx-auto mb-2 hidden h-px w-1/2 bg-neutral-200 md:block" />}
              <ul className="flex flex-col gap-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <SidebarLink item={item} collapsed={collapsed} hideWhenCollapsed={hideWhenCollapsed} onClick={onClose} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className={cn("shrink-0 space-y-4 border-t border-neutral-200 p-4", collapsed && "md:px-2")}>
          <ProfileCard collapsed={collapsed} hideWhenCollapsed={hideWhenCollapsed} />
          <p className={cn("truncate text-center text-xs leading-5 text-neutral-400", hideWhenCollapsed)}>
            &copy; {new Date().getFullYear()} Skill Shikshya Pvt. Ltd.
          </p>
        </div>
      </aside>
    </>
  );
}

function SidebarLink({
  item,
  collapsed,
  hideWhenCollapsed,
  onClick,
}: {
  item: NavItem;
  collapsed: boolean;
  hideWhenCollapsed: string;
  onClick: () => void;
}) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-md p-2 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          collapsed && "md:justify-center",
          isActive
            ? "bg-primary-accent text-foreground font-medium"
            : "text-neutral-700 hover:bg-sidebar-accent hover:text-foreground",
        )
      }
    >
      <item.icon className="size-4 shrink-0" />
      <span className={cn("min-w-0 truncate", hideWhenCollapsed)}>{item.label}</span>
    </NavLink>
  );
}

function initialsOf(name?: string | null) {
  return (
    name
      ?.split(" ")
      .filter(Boolean)
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase() || "U"
  );
}

function ProfileCard({ collapsed, hideWhenCollapsed }: { collapsed: boolean; hideWhenCollapsed: string }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);
  const initials = initialsOf(user?.name);

  return (
    <>
      <DropdownMenu onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-md border p-2 text-left transition-colors outline-none hover:bg-neutral-50 focus-visible:ring-3 focus-visible:ring-ring/50",
              menuOpen && "bg-neutral-50",
              collapsed && "md:justify-center md:border-0 md:p-1",
            )}
            aria-label="Account menu"
          >
            <span className="relative shrink-0">
              <span className="bg-primary-100 text-primary-700 flex size-9 items-center justify-center rounded-full text-xs font-semibold">
                {initials}
              </span>
              <span className="bg-success-key absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-white" />
            </span>
            <span className={cn("font-general-sans min-w-0 flex-1", hideWhenCollapsed)}>
              <span className="block truncate text-sm font-medium">{user?.name}</span>
              <span className="block truncate text-xs leading-5 text-neutral-500">{user?.email}</span>
            </span>
            <ChevronDown className={cn("size-4 shrink-0 transition-transform", menuOpen && "rotate-180", hideWhenCollapsed)} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} className="w-60">
          <DropdownMenuLabel className="font-general-sans flex flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{user?.name}</span>
            <span className="truncate text-xs font-normal text-neutral-500">{user?.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setChangePwOpen(true)}>
            <KeyRound /> Change password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              void logout().then(() => navigate("/login"));
            }}
          >
            <LogOut /> Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={changePwOpen} onOpenChange={setChangePwOpen} />
    </>
  );
}
