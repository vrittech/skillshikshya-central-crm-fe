import { keepPreviousData, useQuery } from "@tanstack/react-query";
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

/** Alias requested by the Calls page spec. */
export const useCallSummary = useCallsSummary;

/** Active branches for the staff branch filter (empty for non-staff). */
export function useCallBranches() {
  return useQuery({
    queryKey: ["calls", "branches"],
    queryFn: () => callsService.branches(),
    staleTime: 5 * 60_000,
  });
}
