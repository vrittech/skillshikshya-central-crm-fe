import { formatDate, formatDateTime, formatNPR } from "@/lib/leads-format";
import type { ApiDuePart } from "@/types/leads-api";

function label(s: string) {
  return s.replace(/_/g, " ");
}

/** History keys shown under another name. */
const KEY_NAMES: Record<string, string> = {
  agent: "Counselor",
  payment_date: "Date",
  transaction_reference: "Reference",
  account_name: "Account",
};

/** "status: active → cancelled · amount: 10000.00" — unchanged values are shown once. */
export function changeText(before: Record<string, unknown>, after: Record<string, unknown>) {
  // Ids sit next to the names they belong to (agent_id with agent); the name is enough.
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter(
    (k) => !k.endsWith("_id"),
  );
  const show = (v: unknown, key?: string) => {
    if (key === "amount" && v != null && v !== "") return formatNPR(Number(v));
    if (key === "payment_date" && typeof v === "string" && v) return formatDateTime(v);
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
      show(before?.[k], k) === show(after?.[k], k)
        ? `${name(k)}: ${show(after?.[k], k)}`
        : `${name(k)}: ${show(before?.[k], k)} → ${show(after?.[k], k)}`,
    )
    .join(" · ");
}
