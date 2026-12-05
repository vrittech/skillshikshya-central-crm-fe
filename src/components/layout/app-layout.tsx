import { useState } from "react";
import { LogOut } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/context/auth";
import { useWorkspace } from "@/context/workspace";

export function AppLayout() {
  const { status, logout } = useAuth();
  const location = useLocation();
  const { workspace } = useWorkspace();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (status === "loading") {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center">
        <Spinner className="text-primary size-8" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    // After signing in, the user lands on the page they asked for (e.g. a lead opened from an email).
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  // Signed in, but no workspace was given to this user yet.
  if (!workspace) {
    return (
      <div className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-lg font-semibold">You don’t have access to any workspace</h1>
        <Button variant="outline" onClick={() => void logout()}>
          <LogOut /> Log out
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <AppSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader onMenuClick={() => setSidebarOpen(true)} />
        <main className="bg-background flex-1 overflow-y-auto">
          {/* A new workspace opens the page fresh: no rows, filters or pages of the last one. */}
          <div key={workspace.slug} className="@container/main w-full p-4 md:p-6 lg:pr-16">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
