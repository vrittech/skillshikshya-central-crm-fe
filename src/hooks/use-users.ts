import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { authService } from "@/services/auth.service";
import { usersService } from "@/services/users.service";
import { useGroups } from "@/hooks/use-groups";
import type { RegisterPayload, UpdateUserPayload } from "@/types";

/** inWorkspace: only people who can open the current workspace (for pickers and filters). */
export function useUsers(page: number, pageSize: number, search = "", inWorkspace = false) {
  return useQuery({
    queryKey: ["users", page, pageSize, search, inWorkspace],
    queryFn: () =>
      usersService.list({
        page,
        page_size: pageSize,
        search: search || undefined,
        in_workspace: inWorkspace || undefined,
      }),
    placeholderData: keepPreviousData,
  });
}

/**
 * Assignable counselors — active users in the "Counselor" role (Django group).
 * Falls back to all active users if no group named like "counselor" exists. Only meaningful on the live API path.
 */
export function useCounselors(search = "", enabled = true) {
  const groups = useGroups(enabled);
  // Every role named like "counselor" ("Counselor", "Senior Counselor"…).
  // With none, anyone can be picked.
  const counselorGroups = (groups.data?.results ?? [])
    .filter((g) => /counsel/i.test(g.name))
    .map((g) => g.id)
    .join(",");
  return useQuery({
    queryKey: ["users", "counselors", search, counselorGroups],
    queryFn: () =>
      usersService.list({
        page: 1,
        page_size: 100,
        search: search || undefined,
        group__in: counselorGroups || undefined,
        is_active: true,
        in_workspace: true,
      }),
    // Wait for groups so the role filter is applied on the first fetch.
    enabled: enabled && !groups.isLoading,
    placeholderData: keepPreviousData,
  });
}

/** Active users a sale can be credited to (users without the user right see themselves). */
export function useAgentOptions(enabled = true) {
  return useQuery({
    queryKey: ["users", "agents"],
    queryFn: () =>
      usersService.list({
        page: 1,
        page_size: 200,
        is_active: true,
        in_workspace: true,
        ordering: "name",
      }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRegisterUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterPayload) => authService.register(payload),
    onSuccess: (data) => {
      toast.success(`Invite sent to ${data.user.email}`);
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Registration failed")),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: UpdateUserPayload }) =>
      usersService.update(id, payload),
    onSuccess: (user) => {
      toast.success(`${user.name} updated`);
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Update failed")),
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => usersService.remove(id),
    onSuccess: () => {
      toast.success("User deleted");
      void qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Delete failed")),
  });
}
