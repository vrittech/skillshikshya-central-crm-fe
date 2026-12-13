import { useQuery } from "@tanstack/react-query";
import { CornerDownLeft, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { useRole } from "@/context/role";
import { showCombo } from "@/lib/shortcuts";
import { leadsService } from "@/services/leads.service";
import type { NavItem } from "@/components/layout/nav";
import type { PageAction } from "./page-actions";

function Keys({ combo }: { combo: string }) {
  return (
    <span className="ml-auto flex gap-1">
      {showCombo(combo).map((k, i) => (
        <Kbd key={i}>{k}</Kbd>
      ))}
    </span>
  );
}

/** ⌘K: find a lead, open a page or run a button on this page. */
export function CommandPalette({
  open,
  onClose,
  pages,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  pages: NavItem[];
  actions: PageAction[];
}) {
  const navigate = useNavigate();
  const { can } = useRole();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const searchLeads = open && can("leads.view") && debounced.length >= 2;
  const leads = useQuery({
    queryKey: ["command-palette", "leads", debounced],
    queryFn: () => leadsService.list({ search: debounced, page_size: 6, with_students: true }),
    enabled: searchLeads,
    staleTime: 30_000,
  });

  const q = query.trim().toLowerCase();
  const shownActions = useMemo(() => actions.filter((a) => a.label.toLowerCase().includes(q)), [actions, q]);
  const shownPages = useMemo(() => pages.filter((p) => p.label.toLowerCase().includes(q)), [pages, q]);
  const leadRows = searchLeads ? (leads.data?.results ?? []) : [];

  function run(fn: () => void) {
    onClose();
    // Let the box close first, so the page under it gets the click or the new page.
    setTimeout(fn, 0);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent instant className="gap-0 overflow-hidden p-0 sm:max-w-xl sm:p-0">
        <DialogTitle className="sr-only">Search</DialogTitle>
        <Command shouldFilter={false} className="[&_[cmdk-input-wrapper]]:border-b">
          <CommandInput value={query} onValueChange={setQuery} placeholder="Search leads, pages, actions…" />
          <CommandList className="max-h-[60vh]">
            <CommandEmpty>{leads.isFetching ? "Searching…" : "No results."}</CommandEmpty>
            {leadRows.length > 0 && (
              <CommandGroup heading="Leads">
                {leadRows.map((l) => (
                  <CommandItem
                    key={`lead-${l.id}`}
                    value={`lead-${l.id}`}
                    onSelect={() => run(() => navigate(`/leads/${l.id}`))}
                  >
                    <UserRound />
                    <span className="truncate">{l.full_name || l.username || l.phone || l.reference_number}</span>
                    <span className="text-muted-foreground ml-auto shrink-0 text-xs">
                      {[l.is_converted && "Student", l.phone].filter(Boolean).join(" · ")}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {shownActions.length > 0 && (
              <CommandGroup heading="On this page">
                {shownActions.map((a) => (
                  <CommandItem key={`action-${a.combo}-${a.label}`} value={`action-${a.combo}-${a.label}`} onSelect={() => run(a.press)}>
                    <CornerDownLeft />
                    <span className="truncate">{a.label}</span>
                    <Keys combo={a.combo} />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {shownPages.length > 0 && (
              <CommandGroup heading="Go to">
                {shownPages.map((p) => (
                  <CommandItem key={`page-${p.to}`} value={`page-${p.to}`} onSelect={() => run(() => navigate(p.to))}>
                    <p.icon />
                    <span>{p.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
