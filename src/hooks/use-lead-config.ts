import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import type { ReassignPayload } from "@/services/lead-config.service";
import {
  campaignsService,
  institutionsService,
  leadPrioritiesService,
  leadSourcesService,
  leadStatusesService,
  leadTagsService,
  learningModesService,
  paymentAccountsService,
} from "@/services/lead-config.service";
import type {
  ApiCampaign,
  ApiInstitution,
  ApiLeadPriority,
  ApiLeadSource,
  ApiLeadStatus,
  ApiLeadTag,
  ApiLearningMode,
  ApiPaymentAccount,
} from "@/types/leads-api";

const BIG = { page: 1, page_size: 100 } as const;

/* ------------------------------------------------------------------ lists */

export function useLeadSources(enabled = true) {
  return useQuery({
    queryKey: ["lead-sources"],
    queryFn: () => leadSourcesService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCampaigns(enabled = true) {
  return useQuery({
    queryKey: ["campaigns"],
    queryFn: () => campaignsService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLeadStatuses(enabled = true) {
  return useQuery({
    queryKey: ["lead-statuses"],
    queryFn: async () => {
      const data = await leadStatusesService.list(BIG);
      data.results = [...data.results].sort((a, b) => a.sort_order - b.sort_order);
      return data;
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLeadPriorities(enabled = true) {
  return useQuery({
    queryKey: ["lead-priorities"],
    queryFn: async () => {
      const data = await leadPrioritiesService.list(BIG);
      data.results = [...data.results].sort((a, b) => a.sort_order - b.sort_order);
      return data;
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLearningModes(enabled = true) {
  return useQuery({
    queryKey: ["learning-modes"],
    queryFn: () => learningModesService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useInstitutions(enabled = true) {
  return useQuery({
    queryKey: ["institutions"],
    queryFn: () => institutionsService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/** Where money is received. Forms offer only the active ones. */
export function usePaymentAccounts(enabled = true) {
  return useQuery({
    queryKey: ["payment-accounts"],
    queryFn: () => paymentAccountsService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useLeadTags(enabled = true) {
  return useQuery({
    queryKey: ["lead-tags"],
    queryFn: () => leadTagsService.list(BIG),
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}

/* ---------------------------------------------------- CRUD mutation hooks */

interface CrudService<T, P> {
  create: (p: P) => Promise<T>;
  update: (id: number, p: Partial<P>) => Promise<T>;
  remove: (id: number) => Promise<void>;
}

export function makeCrudHooks<T, P>(service: CrudService<T, P>, key: string, label: string) {
  function useCreate() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (payload: P) => service.create(payload),
      onSuccess: () => {
        toast.success(`${label} created`);
        void qc.invalidateQueries({ queryKey: [key] });
      },
      onError: (e) => toast.error(apiErrorMessage(e, `Could not create ${label.toLowerCase()}`)),
    });
  }
  function useUpdate() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: ({ id, payload }: { id: number; payload: Partial<P> }) => service.update(id, payload),
      onSuccess: () => {
        toast.success(`${label} updated`);
        void qc.invalidateQueries({ queryKey: [key] });
      },
      onError: (e) => toast.error(apiErrorMessage(e, `Could not update ${label.toLowerCase()}`)),
    });
  }
  function useRemove() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: (id: number) => service.remove(id),
      onSuccess: () => {
        toast.success(`${label} deleted`);
        void qc.invalidateQueries({ queryKey: [key] });
      },
      onError: (e) => toast.error(apiErrorMessage(e, `Could not delete ${label.toLowerCase()}`)),
    });
  }
  return { useCreate, useUpdate, useRemove };
}

export const sourceHooks = makeCrudHooks<ApiLeadSource, Omit<ApiLeadSource, "id">>(
  leadSourcesService,
  "lead-sources",
  "Source",
);
/** Move a source's leads onto other sources, so the source can be deleted. */
export function useReassignSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ReassignPayload }) =>
      leadSourcesService.reassign(id, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["lead-sources"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not move those leads")),
  });
}

export const campaignHooks = makeCrudHooks<ApiCampaign, Omit<ApiCampaign, "id" | "source_name">>(
  campaignsService,
  "campaigns",
  "Campaign",
);
export const statusHooks = makeCrudHooks<ApiLeadStatus, Omit<ApiLeadStatus, "id">>(
  leadStatusesService,
  "lead-statuses",
  "Status",
);
export const priorityHooks = makeCrudHooks<ApiLeadPriority, Omit<ApiLeadPriority, "id">>(
  leadPrioritiesService,
  "lead-priorities",
  "Priority",
);
export const tagHooks = makeCrudHooks<ApiLeadTag, Omit<ApiLeadTag, "id">>(
  leadTagsService,
  "lead-tags",
  "Tag",
);
export const learningModeHooks = makeCrudHooks<ApiLearningMode, Omit<ApiLearningMode, "id">>(
  learningModesService,
  "learning-modes",
  "Learning mode",
);
/** Delete an account that has payments: they move to another account first. */
export function useMoveAndDeleteAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, moveTo }: { id: number; moveTo: number }) => paymentAccountsService.moveAndDelete(id, moveTo),
    onSuccess: (data) => {
      toast.success(`Account deleted, ${data.moved} payment${data.moved === 1 ? "" : "s"} moved`);
      void qc.invalidateQueries({ queryKey: ["payment-accounts"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["enrollments"] });
      void qc.invalidateQueries({ queryKey: ["lead"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the account")),
  });
}

export const paymentAccountHooks = makeCrudHooks<ApiPaymentAccount, Omit<ApiPaymentAccount, "id">>(
  paymentAccountsService,
  "payment-accounts",
  "Account",
);
export const institutionHooks = makeCrudHooks<ApiInstitution, Omit<ApiInstitution, "id">>(
  institutionsService,
  "institutions",
  "Institution",
);
