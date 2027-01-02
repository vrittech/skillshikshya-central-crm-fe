import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRole } from "@/context/role";
import { apiErrorMessage } from "@/lib/api";
import { paymentCorrectionsService } from "@/services/payment-corrections.service";
import type {
  ApiPaymentCorrectionBody,
  ApiPaymentPendingChange,
  ApiPaymentWaitingCorrection,
  PaymentCorrectionListParams,
} from "@/types/leads-api";

/** Who may ask for a payment correction, and who may decide one (never their own). */
export function usePaymentCorrectionRights() {
  const { can } = useRole();
  const ask = can("payment.manage");
  const decide = can("payment.approve_correction");
  return { ask, decide, any: ask || decide };
}

/** Pending and successful payments can be corrected, one request at a time. */
export function canRequestCorrection(p: {
  status: string;
  pending_change?: ApiPaymentPendingChange | null;
  waiting_correction?: ApiPaymentWaitingCorrection | null;
}) {
  return (p.status === "pending" || p.status === "successful") && !p.pending_change && !p.waiting_correction;
}

/** An applied correction changes the balance, the receipt and the history: refresh them all. */
const MONEY_KEYS = [
  "lead", // the lead's payments, enrollments and their history
  "leads",
  "enrollments",
  "payments",
  "invoices",
  "payment-corrections", // the inbox and the count in the menu
  "payment-changes",
  "notifications",
  "students",
  "student",
  "course-batches",
  "reports",
];

export function refreshMoney(qc: QueryClient) {
  for (const key of MONEY_KEYS) void qc.invalidateQueries({ queryKey: [key] });
}

/** Corrections in one status, for the people who decide them. */
export function usePaymentCorrections(params: PaymentCorrectionListParams, enabled = true) {
  return useQuery({
    queryKey: ["payment-corrections", "list", params],
    queryFn: () => paymentCorrectionsService.list(params),
    enabled,
    // Keep the rows while paging, but never show one status's rows under another.
    placeholderData: (previous, query) =>
      (query?.queryKey[2] as PaymentCorrectionListParams | undefined)?.status === params.status ? previous : undefined,
  });
}

/** How many wait for approval (the menu and the Waiting tab). Live updates refresh it, so it isn't polled. */
export function useWaitingCorrectionCount() {
  const { decide } = usePaymentCorrectionRights();
  const query = useQuery({
    queryKey: ["payment-corrections", "count"],
    queryFn: () => paymentCorrectionsService.list({ status: "waiting", page_size: 1 }),
    enabled: decide,
    staleTime: 30_000,
  });
  return query.data?.count ?? 0;
}

/** One payment in full, for the dialog opened from a list that leaves fields out. */
export function usePaymentDetail(
  v: { leadId: number; enrollmentId: number; paymentId: number },
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["lead", "payment", v.leadId, v.enrollmentId, v.paymentId],
    queryFn: () => paymentCorrectionsService.payment(v.leadId, v.enrollmentId, v.paymentId),
    enabled,
  });
}

/** One at a time: a fast double click gets in before the button shows as disabled. */
const ACTION_KEY = ["payment-correction-action"];
const isBusy = (qc: QueryClient) => qc.isMutating({ mutationKey: ACTION_KEY }) > 0;

/** Ask for a correction. Errors are left to the dialog. */
export function useRequestCorrection() {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationKey: ACTION_KEY,
    mutationFn: (v: { leadId: number; enrollmentId: number; paymentId: number; body: ApiPaymentCorrectionBody }) =>
      paymentCorrectionsService.request(v.leadId, v.enrollmentId, v.paymentId, v.body),
    onSuccess: (correction) => {
      toast.success("Correction sent for approval", {
        description: `${correction.summary.join("; ")}. The payment stays as it is until someone approves it.`,
      });
      refreshMoney(qc);
    },
  });
  const mutate: typeof mutation.mutate = (v, options) => {
    if (!isBusy(qc)) mutation.mutate(v, options);
  };
  return { ...mutation, mutate };
}

const DONE = {
  approve: "Correction approved",
  reject: "Correction rejected",
  withdraw: "Correction withdrawn",
} as const;

type Decision = { id: number } & ({ action: "approve" } | { action: "reject"; reason: string } | { action: "withdraw" });

/** Approve, reject (with a reason) or withdraw a waiting correction. */
export function useDecideCorrection() {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationKey: ACTION_KEY,
    mutationFn: (v: Decision) =>
      v.action === "approve"
        ? paymentCorrectionsService.approve(v.id)
        : v.action === "reject"
          ? paymentCorrectionsService.reject(v.id, v.reason)
          : paymentCorrectionsService.withdraw(v.id),
    onSuccess: (c, v) =>
      toast.success(DONE[v.action], {
        description:
          v.action === "approve" ? `${c.lead_name}: ${c.summary.join("; ")}` : `${c.lead_name}: the payment stays as it is.`,
      }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not update the correction")),
    // After an error too: a refused approval can have marked it outdated, or someone else decided it.
    onSettled: () => refreshMoney(qc),
  });
  const mutate: typeof mutation.mutate = (v, options) => {
    if (!isBusy(qc)) mutation.mutate(v, options);
  };
  return { ...mutation, mutate };
}
