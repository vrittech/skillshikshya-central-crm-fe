import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import {
  expensesService,
  mentorCostsService,
  moneySummary,
  mentorsService,
  trainingPaymentsService,
  trainingsService,
  visitsService,
} from "@/services/b2b.service";
import type {
  ExpenseInput,
  MentorCostInput,
  MentorInput,
  TrainingInput,
  TrainingPaymentInput,
  VisitInput,
} from "@/types/b2b";

/* B2B: visits, trainings (payments, mentor costs), mentors and expenses. Each
   change reloads the organization and the money summary too, since its
   timeline, list fields and totals follow. */

type Params = Record<string, string | number | boolean | undefined | null>;

function useReload() {
  const qc = useQueryClient();
  return (...keys: string[]) => {
    for (const k of keys) void qc.invalidateQueries({ queryKey: [k] });
    void qc.invalidateQueries({ queryKey: ["money"] });
    void qc.invalidateQueries({ queryKey: ["lead"] });
    void qc.invalidateQueries({ queryKey: ["leads"] });
  };
}

/* ---------------------------------------------------------------- visits */

export function useVisits(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["visits", "list", params],
    queryFn: () => visitsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useVisitSummary(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["visits", "summary", params],
    queryFn: () => visitsService.summary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveVisit() {
  const reload = useReload();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: VisitInput }) =>
      id != null ? visitsService.update(id, body) : visitsService.create(body),
    onSuccess: (_d, v) => {
      toast.success(v.id != null ? "Visit saved" : "Visit added");
      reload("visits", "trainings");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the visit")),
  });
}

export function useDeleteVisit() {
  const reload = useReload();
  return useMutation({
    mutationFn: (id: number) => visitsService.remove(id),
    onSuccess: () => {
      toast.success("Visit removed");
      reload("visits", "trainings");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the visit")),
  });
}

/* ------------------------------------------------------------- trainings */

export function useTrainings(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["trainings", "list", params],
    queryFn: () => trainingsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useTraining(id: number | null | undefined) {
  return useQuery({
    queryKey: ["trainings", "one", id],
    queryFn: () => trainingsService.get(id as number),
    enabled: id != null,
  });
}

export function useTrainingSummary(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["trainings", "summary", params],
    queryFn: () => trainingsService.summary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveTraining() {
  const reload = useReload();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: TrainingInput }) =>
      id != null ? trainingsService.update(id, body) : trainingsService.create(body),
    onSuccess: (_d, v) => {
      toast.success(v.id != null ? "Training saved" : "Training added");
      reload("trainings", "mentor-costs");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the training")),
  });
}

export function useDeleteTraining() {
  const reload = useReload();
  return useMutation({
    mutationFn: (id: number) => trainingsService.remove(id),
    onSuccess: () => {
      toast.success("Training removed");
      reload("trainings", "mentor-costs", "visits");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the training")),
  });
}

export function useTrainingPayments(trainingId: number | null | undefined) {
  return useQuery({
    queryKey: ["trainings", "payments", trainingId],
    queryFn: () => trainingPaymentsService.list(trainingId as number),
    enabled: trainingId != null,
  });
}

export function useSaveTrainingPayment(trainingId: number) {
  const reload = useReload();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: TrainingPaymentInput }) =>
      id != null
        ? trainingPaymentsService.update(trainingId, id, body)
        : trainingPaymentsService.add(trainingId, body),
    onSuccess: (_d, v) => {
      toast.success(v.id != null ? "Payment saved" : "Payment recorded");
      reload("trainings");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the payment")),
  });
}

export function useDeleteTrainingPayment(trainingId: number) {
  const reload = useReload();
  return useMutation({
    mutationFn: (id: number) => trainingPaymentsService.remove(trainingId, id),
    onSuccess: () => {
      toast.success("Payment removed");
      reload("trainings");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the payment")),
  });
}

/* ---------------------------------------------------------- mentor costs */

export function useMentorCosts(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["mentor-costs", "list", params],
    queryFn: () => mentorCostsService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMentorCostSummary(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["mentor-costs", "summary", params],
    queryFn: () => mentorCostsService.summary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveMentorCost() {
  const reload = useReload();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<MentorCostInput> }) =>
      id != null ? mentorCostsService.update(id, body) : mentorCostsService.create(body as MentorCostInput),
    onSuccess: (_d, v) => {
      toast.success(v.id == null ? "Mentor added" : v.body.status === "paid" && Object.keys(v.body).length <= 2 ? "Marked paid" : "Mentor cost saved");
      reload("mentor-costs", "trainings", "mentors");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the mentor cost")),
  });
}

export function useDeleteMentorCost() {
  const reload = useReload();
  return useMutation({
    mutationFn: (id: number) => mentorCostsService.remove(id),
    onSuccess: () => {
      toast.success("Mentor cost removed");
      reload("mentor-costs", "trainings", "mentors");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the mentor cost")),
  });
}

/* --------------------------------------------------------------- mentors */

export function useMentors(params: Params = {}, enabled = true) {
  return useQuery({
    queryKey: ["mentors", "list", params],
    queryFn: () => mentorsService.list({ page_size: 200, ...params }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveMentor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: MentorInput }) =>
      id != null ? mentorsService.update(id, body) : mentorsService.create(body),
    onSuccess: (_d, v) => {
      toast.success(v.id != null ? "Mentor saved" : "Mentor added");
      void qc.invalidateQueries({ queryKey: ["mentors"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the mentor")),
  });
}

export function useDeleteMentor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => mentorsService.remove(id),
    onSuccess: () => {
      toast.success("Mentor deleted");
      void qc.invalidateQueries({ queryKey: ["mentors"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the mentor")),
  });
}

/* -------------------------------------------------------------- expenses */

export function useExpenses(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["expenses", "list", params],
    queryFn: () => expensesService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useExpenseSummary(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["expenses", "summary", params],
    queryFn: () => expensesService.summary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveExpense() {
  const reload = useReload();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<ExpenseInput> }) =>
      id != null ? expensesService.update(id, body) : expensesService.create(body as ExpenseInput),
    onSuccess: (_d, v) => {
      const onlyPaid = v.id != null && Object.keys(v.body).every((k) => k === "status" || k === "paid_on");
      toast.success(onlyPaid ? "Marked paid" : v.id != null ? "Expense saved" : "Expense added");
      reload("expenses", "trainings", "visits");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the expense")),
  });
}

export function useDeleteExpense() {
  const reload = useReload();
  return useMutation({
    mutationFn: (id: number) => expensesService.remove(id),
    onSuccess: () => {
      toast.success("Expense removed");
      reload("expenses", "trainings", "visits");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the expense")),
  });
}

/* ----------------------------------------------------------------- money */

export function useMoneySummary(params: Params, enabled = true) {
  return useQuery({
    queryKey: ["money", "summary", params],
    queryFn: () => moneySummary(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}
