import { formatNPR } from "@/lib/leads-format";

export const roundMoney = (n: number) => Math.round(n * 100) / 100;

/**
 * What can be taken on an enrollment now: what is left to pay, less payments
 * still pending (they are on their way, not paid yet). Mirrors payment_refusal.
 */
export function availableToTake(
  remaining: number | null | undefined,
  pendingTotal: number | null | undefined,
): number | null {
  if (remaining == null) return null;
  return roundMoney(remaining - (pendingTotal ?? 0));
}

/**
 * The most a payment can be corrected to: what is left to pay, plus this
 * payment's own amount (it is being replaced), less other pending payments.
 * The same room whether the payment is pending or successful: a pending one is
 * in pending_total, so adding its amount back lets it move.
 */
export function availableForCorrection(
  remaining: number | null | undefined,
  pendingTotal: number | null | undefined,
  ownAmount: number,
): number | null {
  if (remaining == null) return null;
  return roundMoney(remaining + ownAmount - (pendingTotal ?? 0));
}

/** Why `amount` can't be taken against `left`, or null if it can. */
export function paymentAmountError(amount: string | undefined, left: number | null): string | null {
  if (left == null) return null;
  if (left <= 0) return "Nothing left to pay";
  if (amount != null && amount.trim() !== "") {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) return "Amount must be more than 0.";
    if (n > left) return `More than left to pay (${formatNPR(left)})`;
  }
  return null;
}

/** What the Record payment dialog says can be taken now, naming pending money. */
export function availableHint(left: number, pendingTotal: number): string {
  if (pendingTotal > 0) {
    return `${formatNPR(left)} can be taken now (${formatNPR(pendingTotal)} pending)`;
  }
  return `Left to pay ${formatNPR(left)}`;
}
