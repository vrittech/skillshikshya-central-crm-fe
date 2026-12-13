import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { apiErrorMessage } from "@/lib/api";
import { b2bLeadsService, contactsService, sectorsService } from "@/services/b2b.service";
import { makeCrudHooks } from "@/hooks/use-lead-config";
import { leadsService, type LeadListParams } from "@/services/leads.service";
import type { ApiSector, LeadContactInput } from "@/types/b2b";

/* --------------------------------------------------------------- sectors */

export function useSectors(enabled = true) {
  return useQuery({
    queryKey: ["sectors"],
    queryFn: () => sectorsService.list({ page: 1, page_size: 100 }),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Add, edit and delete sectors (Settings › Sectors). */
export const sectorHooks = makeCrudHooks<ApiSector, Omit<ApiSector, "id" | "lead_count">>(
  sectorsService,
  "sectors",
  "Sector",
);

/* ---------------------------------------------------------- organizations */

/** The organizations list (the lead list of the B2B workspace). */
export function useOrganizations(params: LeadListParams) {
  return useQuery({
    queryKey: ["leads", "list", params],
    queryFn: () => leadsService.list(params),
    placeholderData: keepPreviousData,
  });
}

/** One organization, as the API sends it. */
export function useOrganization(id: number | undefined) {
  return useQuery({
    queryKey: ["lead", "organization", id],
    queryFn: () => leadsService.get(id as number),
    enabled: id != null && Number.isFinite(id),
  });
}

/** Organizations per stage, with the list's filters (no stage or page). */
export function useStageCounts(params: LeadListParams) {
  return useQuery({
    queryKey: ["leads", "stage-counts", params],
    queryFn: () => b2bLeadsService.stageCounts(params),
    placeholderData: keepPreviousData,
  });
}

/** Organizations with a name like the typed one (4 letters or more). */
export function useNameMatch(name: string, exclude?: number) {
  const debounced = useDebouncedValue(name.trim(), 400);
  return useQuery({
    queryKey: ["leads", "name-match", debounced, exclude],
    queryFn: () => b2bLeadsService.nameMatch(debounced, exclude),
    enabled: debounced.length >= 4,
    staleTime: 30_000,
  });
}

/* --------------------------------------------------------------- contacts */

export function useContacts(leadId: number | undefined) {
  return useQuery({
    queryKey: ["lead", "contacts", leadId],
    queryFn: () => contactsService.list(leadId as number),
    enabled: leadId != null,
  });
}

function useContactsChanged() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["lead"] });
    void qc.invalidateQueries({ queryKey: ["leads"] });
  };
}

export function useSaveContact(leadId: number) {
  const changed = useContactsChanged();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: LeadContactInput }) =>
      id != null ? contactsService.update(leadId, id, body) : contactsService.add(leadId, body),
    onSuccess: (_d, v) => {
      toast.success(v.id != null ? "Contact saved" : "Contact added");
      changed();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the contact")),
  });
}

export function useDeleteContact(leadId: number) {
  const changed = useContactsChanged();
  return useMutation({
    mutationFn: (id: number) => contactsService.remove(leadId, id),
    onSuccess: () => {
      toast.success("Contact removed");
      changed();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the contact")),
  });
}
