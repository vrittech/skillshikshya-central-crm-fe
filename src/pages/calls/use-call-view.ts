import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { viewFromQuery, viewToQuery, type CallView } from "@/lib/call-filters";
import { useDebouncedValue } from "@/lib/use-debounced-value";

/** The view in the URL, and ways to change it. */
export function useCallView() {
  const [params, setParams] = useSearchParams();
  const view = useMemo(() => viewFromQuery(params), [params]);

  /** Changes part of the view. Anything but a page change goes back to page 1. */
  function change(patch: Partial<CallView>) {
    setParams((now) => viewToQuery({ ...viewFromQuery(now), page: 1, ...patch }), { replace: true });
  }

  const [searchText, setSearchText] = useSearchText(view.search, (search) => change({ search }));

  function clearFilters() {
    setSearchText("");
    // The sort is not a filter, so it stays.
    setParams((now) => viewToQuery({ ...viewFromQuery(new URLSearchParams()), sort: viewFromQuery(now).sort }), {
      replace: true,
    });
  }

  return { view, change, clearFilters, searchText, setSearchText };
}

/**
 * The text in the search box. It reaches the URL once typing pauses, and
 * follows the URL when that changes some other way (a link, the back button).
 */
function useSearchText(inUrl: string, onSettled: (text: string) => void) {
  const [text, setText] = useState(inUrl);
  const settled = useDebouncedValue(text.trim());
  // The last value the box and the URL agreed on: tells which of them changed.
  const agreed = useRef(inUrl);

  useEffect(() => {
    if (settled === agreed.current) return;
    agreed.current = settled;
    onSettled(settled);
  });

  useEffect(() => {
    if (inUrl === agreed.current) return;
    agreed.current = inUrl;
    setText(inUrl);
  }, [inUrl]);

  return [text, setText] as const;
}
