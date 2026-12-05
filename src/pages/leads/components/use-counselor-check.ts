import { useState } from "react";
import { useAuth } from "@/context/auth";

/** The lead's counselor, as the call forms know it. assignedTo undefined: not known (the server still checks). */
export interface CounselorOf {
  apiId?: number;
  fullName?: string;
  /** The counselor's user id, or null when nobody is assigned. */
  assignedTo?: string | null;
  assignedToName?: string | null;
}

/**
 * Only the lead's counselor logs its calls. `needed` is true while nobody, or
 * someone else, is the counselor; `assigned()` notes the user took the lead,
 * until the lead is loaded again.
 */
export function useCounselorCheck(lead: CounselorOf | null | undefined) {
  const { user } = useAuth();
  const [took, setTook] = useState<number | null>(null);
  const needed =
    user != null &&
    lead?.apiId != null &&
    lead.assignedTo !== undefined &&
    lead.assignedTo !== String(user.id) &&
    took !== lead.apiId;
  return { needed, assigned: () => setTook(lead?.apiId ?? null) };
}
