import { useMemo } from "react";
import { useUsers } from "@/hooks/use-users";

/** The people who can open this workspace (the B2B team). */
export function useTeam() {
  const q = useUsers(1, 100, "", true);
  return useMemo(() => (q.data?.results ?? []).map((u) => ({ id: u.id, name: u.name })), [q.data]);
}
