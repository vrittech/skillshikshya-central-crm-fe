import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { counselorNeededIn } from "@/lib/counselor-needed";
import { isDueToday, isOverdue } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { globalListsService } from "@/services/global-lists.service";
import { leadsService } from "@/services/leads.service";
import type {
  ApiCompleteFollowupBody,
  ApiFollowup,
  ApiFollowupDue,
  ApiFollowupNext,
  ApiFollowupRemarks,
  ApiFollowupSummary,
  ApiLeadOrigin,
} from "@/types/leads-api";

export type FollowUpBucket = ApiFollowupDue;

export interface FollowUpRow {
  key: string;
  leadId: string;
  leadApiId?: number;
  followupId?: number;
  /** The name to show: the name, else the username, phone or reference. */
  leadName: string;
  /** The name as saved (may be blank) and the username. */
  name: string;
  username?: string;
  phone: string;
  purpose?: string;
  dueAt: string;
  assignedToName?: string;
  assignedToId: number | null;
  /** A payment follow-up made by the reminder job, and its course. */
  payment?: boolean;
  courseName?: string;
  /** Where the lead came from, and its source's name. */
  origin?: ApiLeadOrigin;
  sourceName?: string;
  isConverted?: boolean;
  statusId?: number | null;
  courseId?: number | null;
  bucket: FollowUpBucket;
  /** Missed this many times and moved on; the day it was first due. */
  missedCount: number;
  missedSince?: string | null;
  /** A cancelled one: "Cancelled by Mina on 4 Jan 2027: Duplicate". */
  cancelled?: { reason?: string | null; byName?: string | null; at?: string | null };
  /** The remarks to show in the row, and who wrote them and when ("lead": the lead's own notes). */
  remarks?: { text: string; source: ApiFollowupRemarks["remarks_source"]; by?: string | null; at?: string | null };
}

function bucketOf(dueAt: string): FollowUpBucket {
  if (isDueToday(dueAt)) return "today";
  if (isOverdue(dueAt)) return "overdue";
  return "upcoming";
}

export interface FollowUpListParams {
  page: number;
  pageSize: number;
  search: string;
  due?: FollowUpBucket | "tomorrow";
  /** Payment follow-ups (made by the reminder job) or the others. */
  kind?: "payment" | "other";
  /** One Nepal day, `YYYY-MM-DD`. */
  date?: string;
  /** Course id: leads asking about it, and its payment follow-ups. */
  course?: string;
  /** Leads from there only. */
  origin?: ApiLeadOrigin;
  /** Only the ones missed at least once. */
  missed?: boolean;
  /** Only this user's follow-ups (Mine). */
  assignedTo?: number;
  /** The cancelled ones instead of the open ones, newest first. */
  cancelled?: boolean;
}

/**
 * Global follow-up queue: open follow-ups (pending or missed), soonest first,
 * one page at a time, with overdue / today / upcoming counts across every page.
 * Filtered and paged by `GET /api/followups/`.
 */
export function useFollowUps({
  page,
  pageSize,
  search,
  due,
  kind,
  date,
  course,
  origin,
  missed,
  assignedTo,
  cancelled,
}: FollowUpListParams) {
  const q = useDebouncedValue(search.trim(), 300);
  const filters = {
    open: true,
    assigned_to: assignedTo,
    search: q || undefined,
    payment: kind ? kind === "payment" : undefined,
    date: date || undefined,
    course: course || undefined,
    origin: origin || undefined,
  };

  // The cancelled ones take the same filters; the counts stay the open ones'.
  const listFilters = cancelled ? { ...filters, open: undefined, status: "cancelled" } : filters;
  const query = useQuery({
    queryKey: ["followups", "queue", { page, pageSize, due, missed, ...listFilters }],
    queryFn: () =>
      globalListsService.followups({
        ordering: cancelled ? "-scheduled_at" : "scheduled_at",
        page,
        page_size: pageSize,
        due: cancelled ? undefined : due,
        missed: (!cancelled && missed) || undefined,
        ...listFilters,
      }),
    placeholderData: keepPreviousData,
  });
  const summary = useQuery({
    queryKey: ["followups", "summary", filters],
    queryFn: () => globalListsService.followupsSummary(filters),
    placeholderData: keepPreviousData,
  });

  const rows: FollowUpRow[] = (query.data?.results ?? []).map((f) => ({
    key: `fu-${f.id}`,
    leadId: String(f.lead),
    leadApiId: f.lead,
    followupId: f.id,
    leadName: f.lead_name,
    name: f.lead_full_name ?? f.lead_name,
    username: f.lead_username || undefined,
    phone: f.phone || f.lead_phone || "",
    purpose: f.purpose ?? undefined,
    dueAt: f.scheduled_at,
    assignedToName: f.assigned_to_name,
    assignedToId: f.assigned_to ?? null,
    payment: f.enrollment != null,
    courseName: f.enrollment_course_name ?? f.lead_course_name ?? undefined,
    origin: f.lead_origin,
    sourceName: f.lead_source_name ?? undefined,
    isConverted: f.lead_is_converted ?? false,
    statusId: f.lead_status ?? null,
    courseId: f.lead_course ?? null,
    bucket: f.due ?? bucketOf(f.scheduled_at),
    missedCount: f.missed_count ?? 0,
    missedSince: f.missed_since,
    cancelled:
      f.status === "cancelled"
        ? { reason: f.cancel_reason, byName: f.cancelled_by_name, at: f.cancelled_at }
        : undefined,
    remarks: f.remarks?.trim()
      ? { text: f.remarks.trim(), source: f.remarks_source ?? null, by: f.remarks_by, at: f.remarks_at }
      : undefined,
  }));
  const count = query.data?.count ?? 0;
  const counts: ApiFollowupSummary = summary.data ?? { overdue: 0, today: 0, upcoming: 0, total: 0 };

  return { rows, count, counts, isLoading: query.isLoading };
}

/** Mark a follow-up completed (PATCH the nested endpoint). Recomputes lead_score BE-side. */
const NEXT_TOAST: Record<ApiFollowupNext, string> = {
  follow_up: "Completed · next follow-up set",
  dead: "Completed · moved to Dead leads",
  not_interested: "Completed · moved to Not interested",
  next_batch: "Completed · moved to Interested in next batch",
  student: "Follow-up completed",
  done: "Follow-up completed",
};

/** Complete a follow-up and what comes next (another follow-up, Dead leads...), in one step. */
export function useCompleteFollowup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      leadApiId,
      followupId,
      body,
    }: {
      leadApiId: number;
      followupId: number;
      body: ApiCompleteFollowupBody;
      /** The toast, in place of the one for `next`. */
      done?: string;
    }) => leadsService.completeFollowup(leadApiId, followupId, body),
    onSuccess: (data, { body, done }) => {
      // An action that set the lead aside says where it went.
      const parked = body.action != null && body.next !== "follow_up" ? data.lead.parked_as : "";
      toast.success(done ?? (parked ? NEXT_TOAST[parked] : NEXT_TOAST[body.next]));
      void qc.invalidateQueries({ queryKey: ["lead-actions"] });
      void qc.invalidateQueries({ queryKey: ["followups"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
      // Talk time logged a call and used call minutes.
      if (body.talk_seconds) {
        void qc.invalidateQueries({ queryKey: ["calls"] });
        void qc.invalidateQueries({ queryKey: ["call-minutes"] });
      }
    },
    onError: (e) => {
      // Not the lead's counselor: the dialog asks them to assign themselves.
      if (counselorNeededIn(e)) return;
      toast.error(apiErrorMessage(e, "Could not complete the follow-up"));
    },
  });
}

/** Every follow-up of one lead, as the server sends them. */
export function useLeadFollowups(leadApiId?: number) {
  return useQuery({
    queryKey: ["followups", "lead", leadApiId],
    queryFn: () => leadsService.followups(leadApiId as number),
    enabled: leadApiId != null,
  });
}

/** Change a follow-up: complete, cancel or move it. `done` is the toast. */
export function useUpdateFollowup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      leadApiId,
      followupId,
      payload,
    }: {
      leadApiId: number;
      followupId: number;
      payload: Partial<ApiFollowup>;
      done: string;
    }) => leadsService.updateFollowup(leadApiId, followupId, payload),
    onSuccess: (_data, { done }) => {
      toast.success(done);
      void qc.invalidateQueries({ queryKey: ["followups"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the follow-up")),
  });
}

/** Cancel a pending or missed follow-up, with the reason why. Only its person may. */
export function useCancelFollowup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadApiId, followupId, reason }: { leadApiId: number; followupId: number; reason: string }) =>
      leadsService.cancelFollowup(leadApiId, followupId, reason),
    onSuccess: () => {
      toast.success("Follow-up cancelled");
      void qc.invalidateQueries({ queryKey: ["followups"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not cancel the follow-up")),
  });
}

/** True when the follow-up is the signed-in user's: only they complete, move or cancel it. */
export function useIsMine() {
  const { user } = useAuth();
  return (assignedTo: number | null | undefined) => user?.id != null && assignedTo != null && assignedTo === Number(user.id);
}

/** Make someone else's (or an unassigned) follow-up yours. It shows in the lead's history. */
export function useTakeOverFollowup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadApiId, followupId }: { leadApiId: number; followupId: number }) =>
      leadsService.takeOverFollowup(leadApiId, followupId),
    onSuccess: () => {
      toast.success("Follow-up taken over");
      void qc.invalidateQueries({ queryKey: ["followups"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not take over the follow-up")),
  });
}
