import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { globalListsService } from "@/services/global-lists.service";
import type { ApiPaymentCorrectionBrief, CorrectionMoney } from "@/types/payment-changes";
import type { ApiPaymentMethod, ApiPaymentStatus } from "@/types/leads-api";

export interface PaymentRow {
  id: string;
  leadId?: string;
  /** Parent enrollment — needed to address the nested payment endpoints. */
  enrollmentId?: string;
  leadName: string;
  courseName?: string;
  amount: number;
  paidAt: string;
  method: string;
  accountId?: number | null;
  reference?: string;
  status: string;
  receivedBy?: string;
  /** Active receipt number; null when the payment has none. */
  receiptNumber?: string | null;
  paymentMethod?: ApiPaymentMethod | null;
  notes?: string | null;
  /** The enrollment's money figures, for the correction dialog's amount check. */
  money?: CorrectionMoney;
  /** Id of the correction waiting for approval, or null. */
  pendingChange?: number | null;
  /** The waiting correction was asked for by the signed-in user. */
  pendingChangeMine?: boolean;
  latestCorrection?: ApiPaymentCorrectionBrief | null;
  myRejectedChange?: ApiPaymentCorrectionBrief | null;
}

export interface PaymentListParams {
  page: number;
  pageSize: number;
  search: string;
  status?: ApiPaymentStatus;
  account?: number;
}

/**
 * Global payments ledger, one page at a time, with the count and successful
 * total for the filters across every page, searched, filtered and paged by
 * `GET /api/payments/`.
 */
export function usePayments({ page, pageSize, search, status, account }: PaymentListParams) {
  const q = useDebouncedValue(search.trim(), 300);
  const filters = { search: q || undefined, status, account };

  const query = useQuery({
    queryKey: ["payments", "list", { page, pageSize, ...filters }],
    queryFn: () =>
      globalListsService.payments({ ordering: "-payment_date", page, page_size: pageSize, ...filters }),
    placeholderData: keepPreviousData,
  });
  const summary = useQuery({
    queryKey: ["payments", "summary", filters],
    queryFn: () => globalListsService.paymentsSummary(filters),
    placeholderData: keepPreviousData,
  });

  const rows: PaymentRow[] = (query.data?.results ?? []).map((p) => ({
    id: String(p.id),
    leadId: String(p.lead),
    enrollmentId: String(p.enrollment),
    leadName: p.lead_name,
    courseName: p.course_name,
    amount: Number(p.amount),
    paidAt: p.payment_date,
    method: p.account_name || p.payment_method || "",
    accountId: p.account ?? null,
    reference: p.transaction_reference ?? undefined,
    status: p.status,
    receivedBy: p.received_by_name,
    receiptNumber: p.receipt_number,
    paymentMethod: p.payment_method,
    notes: p.notes ?? null,
    money:
      p.enrollment_remaining != null
        ? {
            remaining_amount: p.enrollment_remaining,
            pending_total: p.enrollment_pending_total,
            total_paid: p.enrollment_total_paid,
            refunds_total: p.enrollment_refunds_total,
          }
        : undefined,
    pendingChange: p.pending_change ?? null,
    pendingChangeMine: p.pending_change_mine ?? false,
    latestCorrection: p.latest_correction ?? null,
    myRejectedChange: p.my_rejected_change ?? null,
  }));
  const count = query.data?.count ?? 0;
  const successfulTotal = Number(summary.data?.successful_total ?? 0);
  return { rows, count, successfulTotal, isLoading: query.isLoading };
}
