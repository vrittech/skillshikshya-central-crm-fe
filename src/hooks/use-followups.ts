import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { isDueToday, isOverdue } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { globalListsService } from "@/services/global-lists.service";
import { leadsService } from "@/services/leads.service";
import type {
  ApiCompleteFollowupBody,
  ApiFollowup,
  ApiFollowupDue,
  ApiFollowupNext,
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
}

/**
 * Global follow-up queue: open follow-ups (pending or missed), soonest first,
 * one page at a time, with overdue / today / upcoming counts across every page.
 * Filtered and paged by `GET /api/followups/`.
 */
export function useFollowUps({ page, pageSize, search, due, kind, date, course, origin }: FollowUpListParams) {
  const q = useDebouncedValue(search.trim(), 300);
  const filters = {
    open: true,
    search: q || undefined,
    payment: kind ? kind === "payment" : undefined,
    date: date || undefined,
    course: course || undefined,
    origin: origin || undefined,
  };

  const query = useQuery({
    queryKey: ["followups", "queue", { page, pageSize, due, ...filters }],
    queryFn: () =>
      globalListsService.followups({
        ordering: "scheduled_at",
        page,
        page_size: pageSize,
        due,
        ...filters,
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
    phone: f.lead_phone ?? "",
    purpose: f.purpose ?? undefined,
    dueAt: f.scheduled_at,
    assignedToName: f.assigned_to_name,
    payment: f.enrollment != null,
    courseName: f.enrollment_course_name ?? f.lead_course_name ?? undefined,
    origin: f.lead_origin,
    sourceName: f.lead_source_name ?? undefined,
    isConverted: f.lead_is_converted ?? false,
    statusId: f.lead_status ?? null,
    courseId: f.lead_course ?? null,
    bucket: f.due ?? bucketOf(f.scheduled_at),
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
    mutationFn: ({ leadApiId, followupId, body }: { leadApiId: number; followupId: number; body: ApiCompleteFollowupBody }) =>
      leadsService.completeFollowup(leadApiId, followupId, body),
    onSuccess: (_data, { body }) => {
      toast.success(NEXT_TOAST[body.next]);
      void qc.invalidateQueries({ queryKey: ["followups"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not complete the follow-up")),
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
