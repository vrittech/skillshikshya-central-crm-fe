import { formatDateTime, formatNPR } from "@/lib/leads-format";
import type {
  ApiPaymentCorrectionFields,
  ApiPaymentCorrectionRequest,
  ApiPaymentPendingChange,
} from "@/types/leads-api";

function fieldValue(key: keyof ApiPaymentCorrectionFields, value: unknown) {
  if (value == null || value === "") return "—";
  if (key === "amount") return formatNPR(Number(value));
  if (key === "payment_date") return formatDateTime(String(value));
  return String(value);
}

/** Before → after lines for the fields that actually change. */
export function correctionSummary(
  c: Pick<ApiPaymentCorrectionRequest, "before" | "after" | "summary">,
): string[] {
  if (c.summary?.length) return c.summary;
  const labels: [keyof ApiPaymentCorrectionFields, string][] = [
    ["amount", "Amount"],
    ["payment_date", "Date"],
    ["account_name", "Account"],
    ["transaction_reference", "Reference"],
    ["notes", "Notes"],
  ];
  const lines: string[] = [];
  for (const [key, label] of labels) {
    const before = c.before?.[key];
    const after = c.after?.[key];
    if (key === "account_name" && before == null && after == null) {
      if ((c.before?.account ?? null) !== (c.after?.account ?? null)) lines.push("Account changed");
      continue;
    }
    if (String(before ?? "") !== String(after ?? "")) {
      lines.push(`${label}: ${fieldValue(key, before)} → ${fieldValue(key, after)}`);
    }
  }
  return lines.length ? lines : ["Payment correction"];
}

export function waitingCorrection(p: {
  pending_correction?: ApiPaymentCorrectionRequest | null;
  latest_correction?: ApiPaymentCorrectionRequest | null;
  pending_change?: ApiPaymentPendingChange | null;
}): ApiPaymentCorrectionRequest | ApiPaymentPendingChange | null {
  if (p.pending_correction) return p.pending_correction;
  if (p.latest_correction?.status === "pending") return p.latest_correction;
  return p.pending_change ?? null;
}
