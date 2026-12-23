import type { Course, JoinType } from "@/types";

/** How a lead or enrollment joins: the listed fee follows it. */
export const JOIN_TYPES: { value: JoinType; label: string; hint: string }[] = [
  { value: "normal", label: "Normal", hint: "Full course price" },
  { value: "jrp", label: "JRP", hint: "Job Ready Program price" },
  { value: "otj", label: "OTJ", hint: "A partner pays" },
];

export const JOIN_LABEL: Record<JoinType, string> = { normal: "Normal", jrp: "JRP", otj: "OTJ" };

/** Pill colours for JRP and OTJ (Normal shows no pill). */
export const JOIN_TONE: Record<JoinType, string> = {
  normal: "border-border text-muted-foreground",
  jrp: "border-violet-200 bg-violet-50 text-violet-700",
  otj: "border-orange-200 bg-orange-50 text-orange-700",
};

export function isJoinType(v: unknown): v is JoinType {
  return v === "normal" || v === "jrp" || v === "otj";
}

/**
 * The fee a course lists for a join type: the full amount (Normal), the JRP
 * price (JRP, null when the course has none) or 0 (OTJ: the partner pays).
 */
export function listedFeeFor(
  course: Pick<Course, "full_amount" | "jrp_amount"> | undefined,
  joinType: JoinType,
): number | null {
  if (joinType === "otj") return 0;
  if (!course) return 0;
  if (joinType === "jrp") return course.jrp_amount != null ? Number(course.jrp_amount) : null;
  return Number(course.full_amount);
}
