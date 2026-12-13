import { Moon, Plus, Sun, TextAlignStart } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Logo } from "@/components/layout/logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { LiveDot } from "@/components/live/live-dot";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import { useTheme } from "@/lib/use-theme";
import { QuickAddLeadDialog } from "@/pages/leads/components/quick-add-lead-dialog";
import { OrganizationFormDialog } from "@/pages/organizations/organization-form-dialog";

function greeting(hour: number) {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** The header on the page background: the greeting on the left, the date and actions on the right. */
export function AppHeader({ onMenuClick }: { onMenuClick: () => void }) {
  const { user } = useAuth();
  const { can } = useRole();
  const { isB2B } = useWorkspace();
  const { pathname } = useLocation();
  const { theme, toggle } = useTheme();
  // The page the New lead dialog was opened on; leaving that page closes it.
  const [quickAddOn, setQuickAddOn] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const firstName = user?.name?.split(" ")[0] ?? "";

  return (
    <header className="sticky top-0 z-30 flex h-[70px] shrink-0 items-center justify-between gap-3 px-4 md:mt-5 md:px-6 lg:pr-16">
      <div className="flex min-w-0 items-center gap-3">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onMenuClick} aria-label="Open navigation">
          <TextAlignStart />
        </Button>
        <Logo markOnly className="text-primary-600 h-8 md:hidden" />
        <p className="hidden truncate text-2xl font-semibold text-neutral-700 md:block">
          {greeting(now.getHours())}
          {firstName ? `, ${firstName}` : ""} 👋
        </p>
      </div>

      <div className="flex items-center gap-2 md:gap-3">
        <p className="font-general-sans hidden text-sm whitespace-nowrap text-neutral-500 xl:block">
          {now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          {" · "}
          {now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </p>
        {can("leads.create") && (
          <>
            <Button aria-keyshortcuts="L" className="hidden h-9 sm:inline-flex" onClick={() => setQuickAddOn(pathname)}>
              <Plus /> {isB2B ? "Add organization" : "Add lead"}
            </Button>
            {isB2B ? (
              <OrganizationFormDialog open={quickAddOn === pathname} onClose={() => setQuickAddOn(null)} />
            ) : (
              <QuickAddLeadDialog
                open={quickAddOn === pathname}
                onOpenChange={(open) => setQuickAddOn(open ? pathname : null)}
              />
            )}
          </>
        )}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggle}
          aria-label={theme === "dark" ? "Light theme" : "Dark theme"}
          title={theme === "dark" ? "Light theme" : "Dark theme"}
        >
          {theme === "dark" ? <Sun /> : <Moon />}
        </Button>
        <LiveDot />
        <NotificationBell />
      </div>
    </header>
  );
}
