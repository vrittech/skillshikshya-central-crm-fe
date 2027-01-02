import {
  ChevronDown,
  KeyRound,
  LogOut,
  TextAlignStart,
} from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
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
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import { useNavFlags } from "@/hooks/use-nav-flags";
import { APPROVE_PAYMENT_CORRECTIONS, useWaitingCorrections } from "@/hooks/use-payment-changes";
import { cn } from "@/lib/utils";
import { useTaskBadge } from "@/hooks/use-tasks";
import { navGroupsFor, navItemVisible, type NavItem } from "./nav";

const COLLAPSE_KEY = "scc.sidebar.collapsed";

export function AppSidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { hasPerm } = useAuth();
  const { canAll } = useRole();
  const { isB2B } = useWorkspace();
  const [collapsed, setCollapsed] = useState<boolean>(
    () => typeof window !== "undefined" && window.localStorage.getItem(COLLAPSE_KEY) === "1",
  );

  useEffect(() => {
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  // Links follow the user's rights.
  const flags = useNavFlags();
  const visible = (item: NavItem) => navItemVisible(item, canAll, hasPerm, flags);
  const groups = navGroupsFor(isB2B)
    .map((group) => ({ ...group, items: group.items.filter(visible) }))
    .filter((group) => group.items.length > 0);

  // Collapsing only applies from tablet up; the phone drawer is always full width.
  const hideWhenCollapsed = collapsed ? "md:hidden" : "";

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/50 md:hidden" aria-hidden onClick={onClose} />}
      <aside
        className={cn(
          // The SkillShikshya sidebar: a green card beside the page.
          "bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col transition-[transform,width] duration-200 md:static md:my-5 md:ml-5 md:translate-x-0 md:overflow-hidden md:rounded-[10px]",
          collapsed ? "md:w-[68px]" : "md:w-[266px]",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className={cn("flex h-[72px] shrink-0 items-center justify-between gap-2 pr-3 pl-5", collapsed && "md:justify-center md:px-0")}>
          {collapsed ? (
            <>
              <Logo className="h-9 md:hidden" />
              <button aria-keyshortcuts="Control+B Meta+B"
                type="button"
                onClick={() => setCollapsed(false)}
                className="hidden rounded-md p-1.5 hover:bg-white/15 focus-visible:ring-3 focus-visible:ring-white/50 md:flex"
                aria-label="Expand sidebar"
                title="Expand sidebar"
              >
                <Logo markOnly />
              </button>
            </>
          ) : (
            <>
              <Logo className="h-9" />
              <Button aria-keyshortcuts="Control+B Meta+B"
                variant="ghost"
                size="icon"
                className="hidden text-white hover:bg-white/15 hover:text-white md:inline-flex"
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
              <p className={cn("text-sidebar-muted flex h-8 items-center px-2.5 text-xs font-medium", hideWhenCollapsed)}>
                {group.label}
              </p>
              {collapsed && index > 0 && <div className="mx-auto mb-2 hidden h-px w-1/2 bg-white/20 md:block" />}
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

        <div className={cn("border-sidebar-border shrink-0 space-y-4 border-t p-4", collapsed && "md:px-2")}>
          <ProfileCard collapsed={collapsed} hideWhenCollapsed={hideWhenCollapsed} />
          <p className={cn("text-sidebar-muted truncate text-center text-xs leading-5", hideWhenCollapsed)}>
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
  const { pathname } = useLocation();
  const elsewhere = item.except?.some((path) => pathname.startsWith(path)) ?? false;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      aria-current={elsewhere ? false : "page"}
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-[4px] p-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-white/50",
          collapsed && "md:justify-center",
          isActive && !elsewhere
            ? "bg-sidebar-primary text-sidebar-primary-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        )
      }
    >
      <span className="relative shrink-0">
        <item.icon className="size-4" />
        {item.badge === "tasks" && collapsed && <TaskBadge dot />}
        {item.badge === "paymentCorrections" && collapsed && <CorrectionBadge dot />}
      </span>
      <span className={cn("min-w-0 flex-1 truncate", hideWhenCollapsed)}>{item.label}</span>
      {item.badge === "tasks" && !collapsed && <TaskBadge />}
      {item.badge === "paymentCorrections" && !collapsed && <CorrectionBadge />}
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
              "flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-md border border-white/25 p-2 text-left transition-colors outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-white/50",
              menuOpen && "bg-white/10",
              collapsed && "md:justify-center md:border-0 md:p-1",
            )}
            aria-label="Account menu"
          >
            <span className="relative shrink-0">
              <span className="flex size-9 items-center justify-center rounded-full bg-white text-xs font-semibold text-[#1a926c]">
                {initials}
              </span>
              <span className="bg-success-key ring-sidebar absolute right-0 bottom-0 size-2.5 rounded-full ring-2" />
            </span>
            <span className={cn("font-general-sans min-w-0 flex-1", hideWhenCollapsed)}>
              <span className="block truncate text-sm font-medium">{user?.name}</span>
              <span className="text-sidebar-muted block truncate text-xs leading-5">{user?.email}</span>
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

/** Payment corrections waiting for approval, beside the menu item. */
function CorrectionBadge({ dot = false }: { dot?: boolean }) {
  const { hasPerm } = useAuth();
  const enabled = hasPerm(APPROVE_PAYMENT_CORRECTIONS);
  const q = useWaitingCorrections(enabled);
  const n = q.data ?? 0;
  if (!enabled || n === 0) return null;
  if (dot) {
    return <span className="absolute -top-1 -right-1 size-2 rounded-full bg-white" aria-hidden />;
  }
  return (
    <span
      className="ml-auto min-w-5 rounded-full bg-white px-1.5 text-center text-[11px] leading-5 font-semibold text-sidebar tabular-nums"
      title={`${n} waiting for approval`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

/** My overdue and due-today tasks (red when any is overdue); new ones count too. */
function TaskBadge({ dot = false }: { dot?: boolean }) {
  const q = useTaskBadge();
  const b = q.data;
  if (!b) return null;
  const n = b.overdue + b.today + b.new;
  if (n === 0) return null;
  const tone = b.overdue > 0 ? "bg-red-500 text-white" : "bg-white text-sidebar";
  if (dot) return <span className={cn("absolute -top-1 -right-1 size-2 rounded-full", tone)} aria-hidden />;
  return (
    <span
      className={cn("ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 font-semibold tabular-nums", tone)}
      title={[b.overdue && `${b.overdue} overdue`, b.today && `${b.today} due today`, b.new && `${b.new} new`].filter(Boolean).join(" · ")}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}
