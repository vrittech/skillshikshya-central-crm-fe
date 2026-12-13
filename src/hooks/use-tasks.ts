import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { taskBucketsService, taskLabelsService, tasksService, type TaskParams } from "@/services/tasks.service";
import type { ApiTask, ApiTaskBucket, ApiTaskLabel, ApiTaskPrefs, TaskInput } from "@/types/tasks";

/* Bucket list. Every change reloads the lists, the counts, the badge and the
   open task; the live updates do the same for changes made by others. */

function useReloadTasks() {
  const qc = useQueryClient();
  return (id?: number) => {
    void qc.invalidateQueries({ queryKey: ["tasks"] });
    if (id != null) void qc.invalidateQueries({ queryKey: ["task", id] });
    void qc.invalidateQueries({ queryKey: ["task-buckets"] });
    // A task linked to a lead shows in its timeline.
    void qc.invalidateQueries({ queryKey: ["lead"] });
  };
}

export function useTasks(params: TaskParams, enabled = true) {
  return useQuery({
    queryKey: ["tasks", "list", params],
    queryFn: () => tasksService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useTaskCounts(params: TaskParams, enabled = true) {
  return useQuery({
    queryKey: ["tasks", "counts", params],
    queryFn: () => tasksService.counts(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** My open tasks: how many, overdue, due today and not opened yet (the menu badge). */
export function useTaskBadge() {
  return useQuery({
    queryKey: ["tasks", "badge"],
    queryFn: () => tasksService.badge(),
    staleTime: 30_000,
    refetchInterval: 5 * 60_000,
  });
}

export function useTask(id: number | null) {
  return useQuery({
    queryKey: ["task", id],
    queryFn: () => tasksService.get(id as number),
    enabled: id != null,
  });
}

export function useTaskPeople() {
  return useQuery({
    queryKey: ["task-people"],
    queryFn: () => tasksService.people(),
    staleTime: 5 * 60_000,
  });
}

export function useTaskBuckets(archived = false) {
  return useQuery({
    queryKey: ["task-buckets", archived],
    queryFn: () => taskBucketsService.list(archived ? { archived: true } : {}),
  });
}

export function useTaskLabels() {
  return useQuery({ queryKey: ["task-labels"], queryFn: () => taskLabelsService.list() });
}

export function useCreateTask() {
  const reload = useReloadTasks();
  return useMutation({
    mutationFn: (body: Partial<TaskInput>) => tasksService.create(body),
    onSuccess: (t) => {
      toast.success("Task added");
      reload(t.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not add the task")),
  });
}

/** Change a task. `quiet` skips the toast (inline edits). */
export function useUpdateTask() {
  const reload = useReloadTasks();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: Partial<TaskInput>; quiet?: boolean }) => tasksService.update(id, body),
    onSuccess: (t, v) => {
      qc.setQueryData<ApiTask>(["task", t.id], t);
      if (t.next_task) toast.success("Done. The next one is on the list.");
      else if (!v.quiet) toast.success(v.body.status === "done" ? "Task done" : "Task saved");
      reload(t.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the task")),
  });
}

export function useDeleteTask() {
  const reload = useReloadTasks();
  return useMutation({
    mutationFn: (id: number) => tasksService.remove(id),
    onSuccess: () => {
      toast.success("Task deleted");
      reload();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the task")),
  });
}

export function useDuplicateTask() {
  const reload = useReloadTasks();
  return useMutation({
    mutationFn: (id: number) => tasksService.duplicate(id),
    onSuccess: (t) => {
      toast.success("Task copied");
      reload(t.id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not copy the task")),
  });
}

export function useMarkTaskSeen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => tasksService.seen(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

/* ---------------------------------------------------------------- inside one task */

export function useTaskChecklist(id: number | null) {
  return useQuery({ queryKey: ["task", id, "checklist"], queryFn: () => tasksService.checklist(id as number), enabled: id != null });
}

export function useTaskComments(id: number | null) {
  return useQuery({ queryKey: ["task", id, "comments"], queryFn: () => tasksService.comments(id as number), enabled: id != null });
}

export function useTaskAttachments(id: number | null) {
  return useQuery({ queryKey: ["task", id, "attachments"], queryFn: () => tasksService.attachments(id as number), enabled: id != null });
}

export function useTaskHistory(id: number | null, enabled = true) {
  return useQuery({ queryKey: ["task", id, "history"], queryFn: () => tasksService.history(id as number), enabled: id != null && enabled });
}

/** A change inside a task (checklist, comment, file): reload it and the lists. */
export function useTaskPart<V>(id: number, fn: (v: V) => Promise<unknown>, error: string, done?: string) {
  const reload = useReloadTasks();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      if (done) toast.success(done);
      reload(id);
    },
    onError: (e) => toast.error(apiErrorMessage(e, error)),
  });
}

/* ------------------------------------------------------------- buckets, labels */

export function useSaveBucket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Partial<Pick<ApiTaskBucket, "name" | "color" | "is_archived">> }) =>
      id != null
        ? taskBucketsService.update(id, body)
        : taskBucketsService.create(body as Pick<ApiTaskBucket, "name" | "color" | "is_archived">),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["task-buckets"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the bucket")),
  });
}

export function useDeleteBucket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => taskBucketsService.remove(id),
    onSuccess: () => {
      toast.success("Bucket deleted");
      void qc.invalidateQueries({ queryKey: ["task-buckets"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the bucket")),
  });
}

export function useSaveLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Pick<ApiTaskLabel, "name" | "color"> }) =>
      id != null ? taskLabelsService.update(id, body) : taskLabelsService.create(body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["task-labels"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the label")),
  });
}

export function useDeleteLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => taskLabelsService.remove(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["task-labels"] });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the label")),
  });
}

export function useTaskPrefs() {
  return useQuery({ queryKey: ["task-prefs"], queryFn: () => tasksService.prefs() });
}

export function useSaveTaskPrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Partial<ApiTaskPrefs>) => tasksService.savePrefs(body),
    onSuccess: (p) => qc.setQueryData(["task-prefs"], p),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save")),
  });
}
