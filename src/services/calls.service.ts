import { api } from "@/lib/api";
import { fileNameFrom, saveBlob } from "@/lib/download";
import type { Paginated } from "@/types";
import type {
  ApiCall,
  CallsFilters,
  CallsParams,
  CallsSummary,
} from "@/types/calls-api";

function clean(params: object) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== undefined && v !== null && v !== "",
    ),
  );
}

export const callsService = {
  async list(params: CallsParams) {
    const { data } = await api.get<Paginated<ApiCall>>("/calls/", {
      params: clean(params),
    });
    return data;
  },

  async summary(params: CallsFilters) {
    const { data } = await api.get<CallsSummary>("/calls/summary/", {
      params: clean(params),
    });
    return data;
  },

  async exportCalls(params: CallsFilters) {
    const res = await api.get<Blob>("/calls/export/", {
      params: clean(params),
      responseType: "blob",
    });
    saveBlob(res.data, fileNameFrom(res.headers["content-disposition"], "calls.csv"));
  },
};
