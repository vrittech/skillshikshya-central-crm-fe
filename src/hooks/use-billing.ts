import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { globalListsService } from "@/services/global-lists.service";
import type { ApiPaymentMethod, ApiPaymentStatus } from "@/types/leads-api";
import type {
  ApiMyRejectedCorrection,
  ApiPaymentLatestCorrection,
  ApiPaymentPendingCorrection,
} from "@/types/payment-changes";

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
  notes?: string | null;
  status: string;
  receivedBy?: string;
  /** Active receipt number; null when the payment has none. */
  receiptNumber?: string | null;
  paymentMethod?: ApiPaymentMethod | null;
  pendingCorrection?: ApiPaymentPendingCorrection | null;
  correctionCount?: number;
  latestCorrection?: ApiPaymentLatestCorrection | null;
  myRejectedCorrection?: ApiMyRejectedCorrection | null;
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
    notes: p.notes ?? null,
    status: p.status,
    receivedBy: p.received_by_name,
    receiptNumber: p.receipt_number,
    paymentMethod: p.payment_method,
    pendingCorrection: p.pending_correction ?? null,
    correctionCount: p.correction_count ?? 0,
    latestCorrection: p.latest_correction ?? null,
    myRejectedCorrection: p.my_rejected_correction ?? null,
  }));
  const count = query.data?.count ?? 0;
  const successfulTotal = Number(summary.data?.successful_total ?? 0);
  return { rows, count, successfulTotal, isLoading: query.isLoading };
}
