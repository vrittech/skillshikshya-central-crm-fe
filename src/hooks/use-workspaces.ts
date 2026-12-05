import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { workspacesService } from "@/services/workspaces.service";

export function useWorkspaceOptions(enabled = true) {
  return useQuery({
    queryKey: ["workspaces"],
    queryFn: () => workspacesService.list(),
    enabled,
    staleTime: 10 * 60 * 1000,
  });
}

/** Settings › Workspaces: every workspace with what it holds. */
export function useManagedWorkspaces() {
  return useQuery({
    queryKey: ["workspaces", "manage"],
    queryFn: () => workspacesService.listManaged(),
  });
}

/** After a change: the lists, and the switcher (it reads the signed-in user's workspaces). */
function useRefreshWorkspaces() {
  const qc = useQueryClient();
  const { refreshUser } = useAuth();
  return () => {
    void qc.invalidateQueries({ queryKey: ["workspaces"] });
    void refreshUser();
  };
}

export function useAddWorkspace() {
  const refresh = useRefreshWorkspaces();
  return useMutation({
    mutationFn: workspacesService.create,
    onSuccess: (ws) => {
      toast.success(`${ws.name} added`);
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not add the workspace")),
  });
}

export function useRenameWorkspace() {
  const refresh = useRefreshWorkspaces();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => workspacesService.rename(id, name),
    onSuccess: () => {
      toast.success("Workspace renamed");
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not rename the workspace")),
  });
}

export function useReorderWorkspaces() {
  const refresh = useRefreshWorkspaces();
  return useMutation({
    mutationFn: workspacesService.reorder,
    onSuccess: refresh,
    onError: (e) => toast.error(apiErrorMessage(e, "Could not move the workspace")),
  });
}

export function useRemoveWorkspace() {
  const refresh = useRefreshWorkspaces();
  return useMutation({
    mutationFn: workspacesService.remove,
    onSuccess: () => {
      toast.success("Workspace deleted");
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the workspace")),
  });
}
