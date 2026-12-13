import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiExpense,
  ApiExpenseSummary,
  ApiLeadContact,
  ApiMentor,
  ApiMentorCost,
  ApiMentorCostSummary,
  ApiMoneySummary,
  ApiSector,
  ApiStageCount,
  ApiTraining,
  ApiTrainingPayment,
  ApiTrainingSummary,
  ApiVisit,
  ApiVisitSummary,
  ExpenseInput,
  LeadContactInput,
  MentorCostInput,
  MentorInput,
  TrainingInput,
  TrainingPaymentInput,
  VisitInput,
} from "@/types/b2b";
import type { ApiPhoneMatch } from "@/types/leads-api";
import { crud } from "./lead-config.service";
import type { LeadListParams } from "./leads.service";

/** Settings › Sectors. */
export const sectorsService = crud<ApiSector, Omit<ApiSector, "id" | "lead_count">>("/sectors/");

const contactsBase = (leadId: number) => `/leads/${leadId}/contacts/`;

/** The people at an organization. */
export const contactsService = {
  async list(leadId: number) {
    const { data } = await api.get<Paginated<ApiLeadContact> | ApiLeadContact[]>(contactsBase(leadId), {
      params: { page_size: 100 },
    });
    return Array.isArray(data) ? data : data.results;
  },
  async add(leadId: number, body: LeadContactInput) {
    const { data } = await api.post<ApiLeadContact>(contactsBase(leadId), body);
    return data;
  },
  async update(leadId: number, id: number, body: Partial<LeadContactInput>) {
    const { data } = await api.patch<ApiLeadContact>(`${contactsBase(leadId)}${id}/`, body);
    return data;
  },
  async remove(leadId: number, id: number) {
    await api.delete(`${contactsBase(leadId)}${id}/`);
  },
};

export const b2bLeadsService = {
  /** Organizations with a name like this one. */
  async nameMatch(name: string, exclude?: number) {
    const { data } = await api.get<ApiPhoneMatch[]>("/leads/name-match/", { params: { name, exclude } });
    return data;
  },
  /** Organizations per stage, with the list's filters. */
  async stageCounts(params: LeadListParams) {
    const { data } = await api.get<ApiStageCount[]>("/leads/stage-counts/", { params });
    return data;
  },
};

/* ------------------------------------------------------------ part 2 */

type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ""));

function resource<T, I>(base: string) {
  return {
    async list(params: Params = {}) {
      const { data } = await api.get<Paginated<T>>(base, { params: clean(params) });
      return data;
    },
    async get(id: number) {
      const { data } = await api.get<T>(`${base}${id}/`);
      return data;
    },
    async create(body: I) {
      const { data } = await api.post<T>(base, body);
      return data;
    },
    async update(id: number, body: Partial<I>) {
      const { data } = await api.patch<T>(`${base}${id}/`, body);
      return data;
    },
    async remove(id: number) {
      await api.delete(`${base}${id}/`);
    },
  };
}

export const visitsService = {
  ...resource<ApiVisit, VisitInput>("/visits/"),
  async summary(params: Params = {}) {
    const { data } = await api.get<ApiVisitSummary>("/visits/summary/", { params: clean(params) });
    return data;
  },
};

export const trainingsService = {
  ...resource<ApiTraining, TrainingInput>("/trainings/"),
  async summary(params: Params = {}) {
    const { data } = await api.get<ApiTrainingSummary>("/trainings/summary/", { params: clean(params) });
    return data;
  },
};

const paymentsBase = (trainingId: number) => `/trainings/${trainingId}/payments/`;

/** Money received for one training. */
export const trainingPaymentsService = {
  async list(trainingId: number) {
    const { data } = await api.get<Paginated<ApiTrainingPayment> | ApiTrainingPayment[]>(paymentsBase(trainingId));
    return Array.isArray(data) ? data : data.results;
  },
  async add(trainingId: number, body: TrainingPaymentInput) {
    const { data } = await api.post<ApiTrainingPayment>(paymentsBase(trainingId), body);
    return data;
  },
  async update(trainingId: number, id: number, body: Partial<TrainingPaymentInput>) {
    const { data } = await api.patch<ApiTrainingPayment>(`${paymentsBase(trainingId)}${id}/`, body);
    return data;
  },
  async remove(trainingId: number, id: number) {
    await api.delete(`${paymentsBase(trainingId)}${id}/`);
  },
};

export const mentorsService = resource<ApiMentor, MentorInput>("/mentors/");

export const mentorCostsService = {
  ...resource<ApiMentorCost, MentorCostInput>("/mentor-costs/"),
  async summary(params: Params = {}) {
    const { data } = await api.get<ApiMentorCostSummary>("/mentor-costs/summary/", { params: clean(params) });
    return data;
  },
};

export const expensesService = {
  ...resource<ApiExpense, ExpenseInput>("/expenses/"),
  async summary(params: Params = {}) {
    const { data } = await api.get<ApiExpenseSummary>("/expenses/summary/", { params: clean(params) });
    return data;
  },
};

/** Money in and out (GET /money/summary/): ?month=YYYY-MM, or nothing for all time. */
export async function moneySummary(params: Params = {}) {
  const { data } = await api.get<ApiMoneySummary>("/money/summary/", { params: clean(params) });
  return data;
}
