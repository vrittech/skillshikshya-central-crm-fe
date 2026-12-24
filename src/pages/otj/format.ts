import { formatNPR } from "@/lib/leads-format";
import type { OtjBatchStatus, OtjPartnerKind } from "@/types/otj";

/** "NPR 15,000" from a money string. */
export function npr(value: string | number | null | undefined) {
  return formatNPR(Number(value ?? 0));
}

/** Round to paisa, so sums of strings don't drift. */
export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

export const KIND_LABEL: Record<OtjPartnerKind, string> = {
  college: "College",
  company: "Company",
  other: "Other",
};

export const KIND_OPTIONS = (Object.keys(KIND_LABEL) as OtjPartnerKind[]).map((value) => ({
  value,
  label: KIND_LABEL[value],
}));

export const STATUS_LABEL: Record<OtjBatchStatus, string> = {
  upcoming: "Upcoming",
  running: "Running",
  closed: "Closed",
  completed: "Completed",
};

export const STATUS_OPTIONS = (Object.keys(STATUS_LABEL) as OtjBatchStatus[]).map((value) => ({
  value,
  label: STATUS_LABEL[value],
}));
