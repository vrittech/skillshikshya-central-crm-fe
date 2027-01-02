import { formatDateToNepalIso, formatDateTime, formatNPR } from "@/lib/leads-format";
import type { PaymentChangeFields, PaymentChangeSnapshot } from "@/types/payment-changes";

export type ChangeField = keyof PaymentChangeFields;

export interface CorrectionDiffRow {
  field: ChangeField;
  label: string;
  before: string;
  after: string;
}

export const CHANGE_LABELS: Record<ChangeField, string> = {
  amount: "Amount",
  payment_date: "Date",
  account: "Account",
  transaction_reference: "Reference",
  notes: "Notes",
};

/** A payment value as staff read it: NPR amounts, Nepal date/time, account name. */
function displayValue(
  field: ChangeField,
  value: unknown,
  accountNames?: Map<number, string>,
): string {
  if (value == null || value === "") return "—";
  if (field === "amount") {
    const n = Number(value);
    return Number.isFinite(n) ? formatNPR(n) : String(value);
  }
  if (field === "payment_date") {
    return formatDateTime(String(value));
  }
  if (field === "account") {
    if (typeof value === "number") return accountNames?.get(value) ?? `Account #${value}`;
    return String(value);
  }
  return String(value);
}

/** The before → after rows for each field changed by a correction request. */
export function correctionRows(
  changes: PaymentChangeFields | null | undefined,
  snapshot: PaymentChangeSnapshot | null | undefined,
  accounts: { id: number; name: string }[] = [],
): CorrectionDiffRow[] {
  const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
  const keys = Object.keys(changes ?? {}).filter(
    (key): key is ChangeField => key in CHANGE_LABELS,
  );
  return keys.map((field) => ({
    field,
    label: CHANGE_LABELS[field],
    before: displayValue(field, snapshot?.[field], accountNames),
    after: displayValue(field, changes?.[field], accountNames),
  }));
}

/** Before → after rows and both people on a "Payment corrected" history row. */
export function correctionHistoryParts(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  accounts: { id: number; name: string }[] = [],
) {
  const hidden = new Set(["payment", "requested_by", "approved_by"]);
  const changes: Record<string, unknown> = {};
  const snapshot: Record<string, unknown> = {};
  for (const key of Object.keys(after ?? {})) {
    if (hidden.has(key) || !(key in CHANGE_LABELS)) continue;
    changes[key] = after?.[key];
    snapshot[key] = before?.[key];
  }
  const people = correctionPeople(before, after);
  return {
    rows: correctionRows(
      changes as PaymentChangeFields,
      snapshot as PaymentChangeSnapshot,
      accounts,
    ),
    ...people,
  };
}

/** The two people on a "Payment corrected" history row. */
export function correctionPeople(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
): { askedBy: string | null; approvedBy: string | null } {
  const asked = before?.requested_by;
  const approved = after?.approved_by;
  return {
    askedBy: asked ? String(asked) : null,
    approvedBy: approved ? String(approved) : null,
  };
}

/** Local datetime input value (Nepal time) for a correction's proposed date. */
export function nepalInputValue(iso: string | undefined): string {
  if (!iso) return "";
  return formatDateToNepalIso(new Date(iso)).slice(0, 16);
}

/** "just now" or "5m ago" for a request row. */
export function agoText(iso: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
