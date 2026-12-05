import { useCallback, useState } from "react";

export interface RecentPick {
  value: string;
  label: string;
}

interface CountedPick extends RecentPick {
  count: number;
}

/** How many different picks are remembered (newest first), so counts survive a while. */
const KEEP = 30;
const storageKey = (key: string) => `recent-picks:${key}`;

function read(key: string): CountedPick[] {
  try {
    const raw = localStorage.getItem(storageKey(key));
    const list = raw ? (JSON.parse(raw) as Partial<CountedPick>[]) : [];
    if (!Array.isArray(list)) return [];
    return list
      .filter((p): p is CountedPick => !!p && !!p.value && !!p.label)
      .map((p) => ({ value: p.value, label: p.label, count: p.count && p.count > 0 ? p.count : 1 }))
      .slice(0, KEEP);
  } catch {
    return [];
  }
}

/** Most picked first; equal counts keep the newest first (sort is stable). */
function top(list: CountedPick[], limit: number): RecentPick[] {
  return [...list]
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(({ value, label }) => ({ value, label }));
}

/** What this browser picks most for a field, to offer as chips. */
export function useRecentPicks(key: string, limit = 5) {
  const [picks, setPicks] = useState<RecentPick[]>(() => top(read(key), limit));
  const remember = useCallback(
    (pick: RecentPick | null | undefined) => {
      if (!pick?.value || !pick.label) return;
      const list = read(key);
      const count = (list.find((p) => p.value === pick.value)?.count ?? 0) + 1;
      const next = [
        { value: pick.value, label: pick.label, count },
        ...list.filter((p) => p.value !== pick.value),
      ].slice(0, KEEP);
      try {
        localStorage.setItem(storageKey(key), JSON.stringify(next));
      } catch {
        // storage full or blocked: chips just stay as they were
      }
      setPicks(top(next, limit));
    },
    [key, limit],
  );
  return { picks, remember };
}
