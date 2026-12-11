import { useState } from "react";

/** The Last activity column on the Responded tab: the last call, or the last other change. */
export type ActivityView = "call" | "other";

/** Sorted by last activity on the other tabs: the newer of the last call and the last other change. */
export const ANY_ACTIVITY_ORDERING = "-last_any_at";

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

/** How a tab is sorted: its own order (newest first), or by last activity. */
export type LeadSort = "newest" | "activity";

const SORT_KEY = "leads.sort";

function readSorts(): Record<string, LeadSort> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SORT_KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(
      Object.entries(saved).filter(
        (entry): entry is [string, LeadSort] => entry[1] === "newest" || entry[1] === "activity",
      ),
    );
  } catch {
    return {};
  }
}

/** The sort picked on each tab, kept for the next visit. Responded starts on Last activity. */
export function useLeadSort(tab: string) {
  const [sorts, setSorts] = useState(readSorts);
  const sort: LeadSort = sorts[tab] ?? (tab === "responded" ? "activity" : "newest");
  const pickSort = (s: LeadSort) => {
    const next = { ...sorts, [tab]: s };
    setSorts(next);
    try {
      localStorage.setItem(SORT_KEY, JSON.stringify(next));
    } catch {
      // Storage blocked: the pick lasts until reload.
    }
  };
  return [sort, pickSort] as const;
}
