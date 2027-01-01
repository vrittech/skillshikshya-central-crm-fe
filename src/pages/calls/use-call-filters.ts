import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { nepalToday } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { CallsFilters } from "@/types/calls-api";

export const DEFAULT_ORDERING = "-call_timestamp";

const DIRECTIONS = ["inbound", "outbound", "whatsapp"] as const;

export type DatePreset = "today" | "week" | "month";

/** The Nepal days a preset covers, both ends included. */
export function presetRange(preset: DatePreset): { from: string; to: string } {
  const to = nepalToday();
  if (preset === "today") return { from: to, to };
  if (preset === "month") return { from: `${to.slice(0, 8)}01`, to };
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 6);
  return { from: start.toISOString().slice(0, 10), to };
}

/** The Calls page's filters, sort and page, all kept in the address. */
export function useCallFilters() {
  const [params, setParams] = useSearchParams();

  /** Changing anything but the page goes back to page 1. */
  function update(changes: Record<string, string>, { replace = false } = {}) {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (!("page" in changes)) next.delete("page");
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace },
    );
  }

  const urlSearch = params.get("search") ?? "";
  const [search, setSearch] = useState(urlSearch);
  const [seenUrlSearch, setSeenUrlSearch] = useState(urlSearch);
  // Back, forward or Clear filters changed the address: the box follows it.
  if (urlSearch !== seenUrlSearch) {
    setSeenUrlSearch(urlSearch);
    if (urlSearch !== search.trim()) setSearch(urlSearch);
  }

  const debounced = useDebouncedValue(search, 300);
  useEffect(() => {
    const text = debounced.trim();
    if (text !== urlSearch) update({ search: text }, { replace: true });
    // Only typing writes the address; a change of address must not write it back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const direction = DIRECTIONS.find((d) => d === params.get("direction"));
  const ordering = params.get("ordering") ?? DEFAULT_ORDERING;
  const createdBy = Number(params.get("created_by")) || undefined;

  const filters: CallsFilters = {
    search: urlSearch || undefined,
    date_from: params.get("date_from") || undefined,
    date_to: params.get("date_to") || undefined,
    direction,
    outcome: params.get("outcome") || undefined,
    created_by: createdBy,
  };

  return {
    filters,
    ordering,
    page: Math.max(1, Math.floor(Number(params.get("page")) || 1)),
    search,
    setSearch,
    update,
    filtered: Object.values(filters).some((v) => v !== undefined),
    clear: () => {
      setSearch("");
      setParams({});
    },
  };
}
