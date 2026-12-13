/**
 * The workspace the user has open: B2C or Master class. Each has its own
 * leads, settings, call minutes and logins to other tools; company details
 * are shared. The switcher sits under the logo.
 */

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { b2bNavGroups } from "@/components/layout/nav";
import { useAuth } from "@/context/auth";
import { setCurrentWorkspace } from "@/lib/workspace-scope";
import type { Workspace } from "@/types";

interface WorkspaceState {
  workspace: Workspace | null;
  /** Workspaces the user may open. */
  workspaces: Workspace[];
  isMasterclass: boolean;
  /** B2B: one lead is one organization (college, company…), with its own screens. */
  isB2B: boolean;
  setWorkspace: (slug: string) => void;
}

const WorkspaceContext = createContext<WorkspaceState | null>(null);

const storageKey = (userId: number) => `scc.workspace.${userId}`;

function readStored(userId: number): string | null {
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
}

function writeStored(userId: number, slug: string) {
  try {
    localStorage.setItem(storageKey(userId), slug);
  } catch {
    // Storage blocked: the pick lasts until reload.
  }
}

/** The stored pick if the user may still open it, else the default, else the first. */
function resolve(workspaces: Workspace[], wanted: string | null): Workspace | null {
  return (
    workspaces.find((w) => w.slug === wanted) ??
    workspaces.find((w) => w.is_default) ??
    workspaces[0] ??
    null
  );
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const userId = user?.id ?? null;
  const workspaces = useMemo(() => user?.open_workspaces ?? [], [user?.open_workspaces]);

  const [picked, setPicked] = useState<{ userId: number | null; slug: string | null }>({
    userId: null,
    slug: null,
  });
  let slug = picked.slug;
  if (picked.userId !== userId) {
    slug = userId != null ? readStored(userId) : null;
    setPicked({ userId, slug });
  }
  // A link from an email names the workspace its lead is in (?workspace=b2c).
  const linked = new URLSearchParams(location.search).get("workspace");
  if (userId != null && linked && linked !== slug && workspaces.some((w) => w.slug === linked)) {
    slug = linked;
    setPicked({ userId, slug });
  }
  const workspace = resolve(workspaces, slug);
  // Set while rendering, so the first requests of the pages below carry it.
  setCurrentWorkspace(workspace?.slug ?? null);

  const setWorkspace = useCallback(
    (next: string) => {
      if (userId == null || next === workspace?.slug) return;
      setCurrentWorkspace(next);
      writeStored(userId, next);
      setPicked({ userId, slug: next });
      // Records of the other workspace go; the page starts again at its section.
      void queryClient.resetQueries();
      const section = window.location.pathname.split("/")[1] ?? "";
      // B2B has fewer screens: one it doesn't have opens Organizations.
      const inB2B = b2bNavGroups.some((g) => g.items.some((i) => i.to === `/${section}`));
      navigate(next === "b2b" && !inB2B ? "/leads" : `/${section}`);
    },
    [userId, workspace?.slug, queryClient, navigate],
  );

  // Keep the linked workspace open from now on, and take it out of the address.
  useEffect(() => {
    if (userId == null || !linked || workspace?.slug !== linked) return;
    if (readStored(userId) !== linked) {
      writeStored(userId, linked);
      void queryClient.resetQueries();
    }
    const params = new URLSearchParams(location.search);
    params.delete("workspace");
    const search = params.toString();
    navigate(
      { pathname: location.pathname, search: search ? `?${search}` : "", hash: location.hash },
      { replace: true, state: location.state },
    );
  }, [userId, linked, workspace?.slug, location, navigate, queryClient]);

  // Access was taken away: reload who the user is, which picks another workspace.
  useEffect(() => {
    const onDenied = () => void refreshUser();
    window.addEventListener("workspace:denied", onDenied);
    return () => window.removeEventListener("workspace:denied", onDenied);
  }, [refreshUser]);

  const value = useMemo<WorkspaceState>(
    () => ({
      workspace,
      workspaces,
      isMasterclass: workspace?.slug === "masterclass",
      isB2B: workspace?.slug === "b2b",
      setWorkspace,
    }),
    [workspace, workspaces, setWorkspace],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
