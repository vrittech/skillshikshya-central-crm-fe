import type { ApiLeadParked } from "@/types/leads-api";

/** The lead tabs beside Dead leads, by name. */
export const PARKED_LABEL: Record<ApiLeadParked, string> = {
  not_interested: "Not interested",
  next_batch: "Interested in next batch",
};
