import { api } from "@/lib/api";
import { fileNameFrom } from "@/lib/download";
import type { Paginated } from "@/types";
import type { ApiCall, CallBranch, CallsFilters, CallsParams, CallsSummary } from "@/types/calls-api";

/** Drops empty values so they don't reach the query string. */
function clean(params: object) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

/** Calls across every lead, newest first. */
export const callsService = {
  async list(params: CallsParams) {
    const { data } = await api.get<Paginated<ApiCall>>("/calls/", { params: clean(params) });
    return data;
  },
  async summary(params: CallsFilters) {
    const { data } = await api.get<CallsSummary>("/calls/summary/", { params: clean(params) });
    return data;
  },
  /** The branches the user can narrow the calls to (none for a branch user). */
  async branches() {
    const { data } = await api.get<CallBranch[]>("/calls/branches/");
    return data;
  },
  /**
   * Every call the filters pick (all pages), as the server's CSV file. Fetched
   * here rather than opened as a link, so it goes with the session and the
   * open workspace like every other request.
   */
  async exportCsv(params: CallsFilters & { ordering?: string }, fallbackName: string) {
    const res = await api.get<Blob>("/calls/export/", { params: clean(params), responseType: "blob" });
    const disposition = res.headers["content-disposition"] as string | undefined;
    return { blob: res.data, filename: fileNameFrom(disposition, fallbackName) };
  },
};
