import { formatDate, formatDateTime, formatNPR } from "@/lib/leads-format";
import type { ApiDuePart } from "@/types/leads-api";

function label(s: string) {
  return s.replace(/_/g, " ");
}

/** History keys shown under another name. */
const KEY_NAMES: Record<string, string> = { agent: "Counselor" };

/** "status: active → cancelled · amount: 10000.00" — unchanged values are shown once. */
export function changeText(before: Record<string, unknown>, after: Record<string, unknown>) {
  // Ids sit next to the names they belong to (agent_id with agent); the name is enough.
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
    (k) => !k.endsWith("_id"),
  );
  const show = (v: unknown) => {
    if (Array.isArray(v)) {
      if (!v.length) return "—";
      return (v as ApiDuePart[])
        .map((p) => `${formatDate(p.due_on)} ${formatNPR(Number(p.amount))}`)
        .join(", ");
    }
    if (v == null || v === "") return "—";
    // An email (Teams account) is shown as it is.
    return String(v).includes("@") ? String(v) : label(String(v));
  };
  const name = (k: string) => KEY_NAMES[k] ?? label(k).replace(/^./, (c) => c.toUpperCase());
  return keys
    .map((k) =>
      show(before?.[k]) === show(after?.[k])
        ? `${name(k)}: ${show(after?.[k])}`
        : `${name(k)}: ${show(before?.[k])} → ${show(after?.[k])}`,
    )
    .join(" · ");
}

const CORRECTION_LABELS: Record<string, string> = {
  amount: "Amount",
  payment_date: "Date",
  account: "Account",
  transaction_reference: "Reference",
  notes: "Note",
};
const CORRECTION_FIELDS = ["amount", "payment_date", "account", "transaction_reference", "notes"];

/**
 * One line per corrected payment field for the "Payment corrected" history
 * row: "Amount: NPR 5,000 → NPR 6,000". The history row also stores the
 * payment id and both people's names in before/after; those are rendered
 * separately, not as changed fields.
 */
export function paymentCorrectionLines(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): string[] {
  const show = (field: string, side: "before" | "after") => {
    const values = side === "before" ? before : after;
    const value = values?.[field];
    if (field === "amount") {
      return value == null || value === "" ? "—" : formatNPR(Number(value));
    }
    if (field === "payment_date") {
      return value ? formatDateTime(String(value)) : "—";
    }
    if (field === "account") {
      const name = values?.account_name;
      return name ? String(name) : value == null || value === "" ? "—" : String(value);
    }
    return value == null || value === "" ? "—" : String(value);
  };

  const keys = CORRECTION_FIELDS.filter(
    (key) => key in (before ?? {}) || key in (after ?? {}),
  );
  return keys.map(
    (key) => `${CORRECTION_LABELS[key]}: ${show(key, "before")} → ${show(key, "after")}`,
  );
}
