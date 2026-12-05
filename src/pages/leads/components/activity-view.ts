import { useState } from "react";

/** The Last activity column on the Responded tab: the last call, or the last other change. */
export type ActivityView = "call" | "other";

const VIEW_KEY = "leads.last-activity";

function readView(): ActivityView {
  try {
    return localStorage.getItem(VIEW_KEY) === "other" ? "other" : "call";
  } catch {
    return "call";
  }
}

/** The Responded tab's sort: newest first by the column shown; leads with none go last. */
export const ACTIVITY_ORDERING: Record<ActivityView, string> = {
  call: "-last_call_at",
  other: "-last_other_at",
};

/** The picked view, kept for the next visit. */
export function useActivityView() {
  const [view, setView] = useState<ActivityView>(readView);
  const pickView = (v: ActivityView) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Storage blocked: the pick lasts until reload.
    }
  };
  return [view, pickView] as const;
}
