import { api } from "@/lib/api";
import type { ManagedWorkspace, Workspace } from "@/types";

export const workspacesService = {
  /** Every workspace, for choosing which ones a user may open. */
  async list() {
    const { data } = await api.get<Workspace[]>("/workspaces/");
    return data;
  },
  /** Every workspace with what it holds (admins). */
  async listManaged() {
    const { data } = await api.get<ManagedWorkspace[]>("/workspaces/");
    return data;
  },
  /** A new workspace; `copy_from` gives it that workspace's statuses, sources, campaigns, priorities and tags. */
  async create(body: { name: string; copy_from: number | null }) {
    const { data } = await api.post<ManagedWorkspace>("/workspaces/", body);
    return data;
  },
  async rename(id: number, name: string) {
    const { data } = await api.patch<ManagedWorkspace>(`/workspaces/${id}/`, { name });
    return data;
  },
  /** Every workspace id, in the new order. */
  async reorder(ids: number[]) {
    const { data } = await api.post<ManagedWorkspace[]>("/workspaces/reorder/", { ids });
    return data;
  },
  async remove(id: number) {
    await api.delete(`/workspaces/${id}/`);
  },
};
