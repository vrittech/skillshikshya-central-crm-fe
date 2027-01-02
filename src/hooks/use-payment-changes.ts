import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import {
  paymentChangesService,
  type PaymentChangeListParams,
} from "@/services/payment-changes.service";
import type { PaymentChangeRequest, PaymentChangeStatus } from "@/types/payment-changes";

/** Waiting payment corrections in the current workspace (inbox + sidebar count). */
export function usePaymentChanges({
  status = "pending",
  page = 1,
  pageSize = 25,
  enabled = true,
}: {
  status?: PaymentChangeStatus;
  page?: number;
  pageSize?: number;
  enabled?: boolean;
} = {}) {
  return useQuery({
    queryKey: ["payment-changes", "list", { status, page, pageSize }],
    queryFn: () => paymentChangesService.list({ status, page, page_size: pageSize }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Count of waiting corrections for the menu badge. */
export function useWaitingPaymentChanges(enabled = true) {
  return useQuery({
    queryKey: ["payment-changes", "waiting-count"],
    queryFn: () => paymentChangesService.list({ status: "pending", page_size: 1 }),
    enabled,
    select: (data) => data.count,
  });
}

function invalidatePaymentMoney(qc: ReturnType<typeof useQueryClient>, change: PaymentChangeRequest) {
  // The inbox list and menu count.
  void qc.invalidateQueries({ queryKey: ["payment-changes"] });
  // The enrollment's payments, money card and history.
  void qc.invalidateQueries({ queryKey: ["lead"] });
  void qc.invalidateQueries({ queryKey: ["enrollments"] });
  void qc.invalidateQueries({ queryKey: ["payments"] });
  void qc.invalidateQueries({ queryKey: ["invoices"] });
  if (change.lead) {
    void qc.invalidateQueries({ queryKey: ["lead", change.lead] });
  }
}

export function useDecidePaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      approve,
      reason = "",
    }: {
      id: number;
      approve: boolean;
      reason?: string;
    }) =>
      approve
        ? paymentChangesService.approve(id)
        : paymentChangesService.reject(id, reason),
    onSuccess: (change, vars) => {
      toast.success(vars.approve ? "Payment correction approved" : "Payment correction rejected", {
        description: `${change.student_name || change.lead_name} · ${change.course_name}`,
      });
      invalidatePaymentMoney(qc, change);
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not decide the payment correction"));
      // An outdated request or a race changes the list; refresh it.
      void qc.invalidateQueries({ queryKey: ["payment-changes"] });
    },
  });
}

export function useWithdrawPaymentChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => paymentChangesService.withdraw(id),
    onSuccess: (change) => {
      toast.success("Correction withdrawn");
      invalidatePaymentMoney(qc, change);
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not withdraw the correction"));
      void qc.invalidateQueries({ queryKey: ["payment-changes"] });
    },
  });
}

/** Re-export for callers that only need the list type. */
export type { PaymentChangeListParams };
