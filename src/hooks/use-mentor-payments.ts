import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { mentorPaymentsService } from "@/services/mentor-payments.service";
import type { MentorPaymentBody, MentorPaymentParams } from "@/types/mentor-payments";

const KEY = "mentor-payments";

/** A mentor payment changes the mentor's totals, the batch money and batch profit. */
function useRefresh() {
  const qc = useQueryClient();
  return () => {
    for (const key of [KEY, "mentors", "course-batches", "reports"]) void qc.invalidateQueries({ queryKey: [key] });
  };
}

export function useMentorPayments(params: MentorPaymentParams, enabled = true) {
  return useQuery({
    queryKey: [KEY, "list", params],
    queryFn: () => mentorPaymentsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMentorPaymentSummary(params: MentorPaymentParams, enabled = true) {
  return useQuery({
    queryKey: [KEY, "summary", params],
    queryFn: () => mentorPaymentsService.summary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Add (no id) or edit. Field errors (400) are left to the form. */
export function useSaveMentorPayment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: MentorPaymentBody }) =>
      id != null ? mentorPaymentsService.update(id, body) : mentorPaymentsService.create(body),
    onSuccess: (_d, v) => {
      const onlyPaid = v.id != null && v.body.status === "paid" && Object.keys(v.body).length <= 2;
      toast.success(onlyPaid ? "Marked paid" : v.id != null ? "Mentor payment saved" : "Mentor payment added");
      refresh();
    },
  });
}

export function useDeleteMentorPayment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: number) => mentorPaymentsService.remove(id),
    onSuccess: () => {
      toast.success("Mentor payment deleted");
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the payment")),
  });
}

/** Mark ticked payments paid; the skipped ones and why go in a toast. */
export function useMarkMentorPaymentsPaid() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ ids, paid_on }: { ids: number[]; paid_on?: string }) => mentorPaymentsService.markPaid(ids, paid_on),
    onSuccess: (r) => {
      const skipped = r.skipped.length;
      const title = `${r.marked} marked paid`;
      if (skipped) {
        const reasons = [...new Set(r.skipped.map((s) => s.reason))].join(" ");
        toast.warning(`${title} · ${skipped} skipped`, { description: reasons });
      } else {
        toast.success(title);
      }
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not mark them paid")),
  });
}
