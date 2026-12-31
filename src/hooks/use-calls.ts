import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { saveBlob } from "@/lib/download";
import { nepalToday } from "@/lib/leads-format";
import { callsService } from "@/services/calls.service";
import type { CallsFilters, CallsParams } from "@/types/calls-api";

export function useCalls(params: CallsParams, enabled = true) {
  return useQuery({
    queryKey: ["calls", "list", params],
    queryFn: () => callsService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useCallsSummary(params: CallsFilters, enabled = true) {
  return useQuery({
    queryKey: ["calls", "summary", params],
    queryFn: () => callsService.summary(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** The branch picker's options: empty for a user kept inside one branch. */
export function useCallBranches() {
  return useQuery({
    queryKey: ["calls", "branches"],
    queryFn: () => callsService.branches(),
    staleTime: 10 * 60 * 1000,
  });
}

/** Download the calls the filters pick as calls-YYYY-MM-DD.csv. `isPending` while the file is made. */
export function useExportCalls() {
  return useMutation({
    mutationFn: (params: CallsFilters & { ordering?: string }) =>
      callsService.exportCsv(params, `calls-${nepalToday()}.csv`),
    onSuccess: ({ blob, filename }) => saveBlob(blob, filename),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not export the calls")),
  });
}
