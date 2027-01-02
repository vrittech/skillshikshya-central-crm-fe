import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { globalListsService } from "@/services/global-lists.service";
import type { ApiPaymentCorrectionRequest, ApiPaymentMethod, ApiPaymentPendingChange, ApiPaymentStatus } from "@/types/leads-api";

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
  correctionWaiting?: boolean;
  pendingCorrection?: ApiPaymentCorrectionRequest | null;
  latestCorrection?: ApiPaymentCorrectionRequest | null;
  corrected?: boolean;
  correctionCount?: number;
  pendingChange?: ApiPaymentPendingChange | null;
  editCount?: number;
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
    correctionWaiting: p.correction_waiting ?? false,
    pendingCorrection: p.pending_correction ?? null,
    latestCorrection: p.latest_correction ?? null,
    corrected: p.corrected ?? false,
    correctionCount: p.correction_count ?? 0,
    pendingChange: p.pending_change ?? null,
    editCount: p.edit_count ?? 0,
  }));
  const count = query.data?.count ?? 0;
  const successfulTotal = Number(summary.data?.successful_total ?? 0);
  return { rows, count, successfulTotal, isLoading: query.isLoading };
}
