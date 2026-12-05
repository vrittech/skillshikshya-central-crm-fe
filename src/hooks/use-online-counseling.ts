import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { type HostFilter, onlineCounselingService } from "@/services/online-counseling.service";
import type { CounselingView } from "@/types/online-counseling";

const KEY = ["online-counseling"];
// The server answers from its own copy of the bookings, so asking often is cheap;
// it reads TidyCal again only when a booking changes.
const STALE = 30_000;

export function useCounselingSummary(host: HostFilter, enabled = true) {
  return useQuery({
    queryKey: [...KEY, "summary", host],
    queryFn: () => onlineCounselingService.summary(host),
    staleTime: STALE,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** When the server has read new bookings, the lists and calendar ask again too. */
export function useFollowBookings(fetchedAt: string | undefined) {
  const qc = useQueryClient();
  const last = useRef(fetchedAt);
  useEffect(() => {
    if (fetchedAt && last.current && fetchedAt !== last.current) {
      void qc.invalidateQueries({ queryKey: [...KEY, "bookings"] });
      void qc.invalidateQueries({ queryKey: [...KEY, "calendar"] });
    }
    last.current = fetchedAt;
  }, [fetchedAt, qc]);
}

/** Refresh: the server reads TidyCal again, then everything on the page asks again. */
export function useRefreshCounseling(host: HostFilter) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => onlineCounselingService.summary(host, true),
    onSuccess: (data) => {
      qc.setQueryData([...KEY, "summary", host], data);
      void qc.invalidateQueries({ queryKey: KEY, predicate: (q) => q.queryKey[1] !== "summary" });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't refresh from TidyCal")),
  });
}

export function useBookings(view: CounselingView, host: HostFilter, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...KEY, "bookings", view, host],
    queryFn: ({ pageParam }) => onlineCounselingService.bookings(view, pageParam, host),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.has_next ? last.page + 1 : undefined),
    staleTime: STALE,
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCalendarBookings(start: string, end: string, host: HostFilter) {
  return useQuery({
    queryKey: [...KEY, "calendar", start, end, host],
    queryFn: () => onlineCounselingService.calendar(start, end, host),
    staleTime: STALE,
    placeholderData: keepPreviousData,
  });
}

export function useBookingTypes(enabled: boolean) {
  return useQuery({
    queryKey: [...KEY, "booking-types"],
    queryFn: () => onlineCounselingService.bookingTypes(),
    staleTime: 30 * 60_000,
    enabled,
  });
}
