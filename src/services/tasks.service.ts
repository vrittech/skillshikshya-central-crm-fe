import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiChecklistItem,
  ApiTask,
  ApiTaskAttachment,
  ApiTaskBadge,
  ApiTaskBucket,
  ApiTaskComment,
  ApiTaskCounts,
  ApiTaskEvent,
  ApiTaskLabel,
  ApiTaskPrefs,
  TaskInput,
  TaskPerson,
} from "@/types/tasks";

export type TaskParams = Record<string, string | number | boolean | undefined | null>;
const clean = (p: TaskParams) =>
  Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ""));

const plain = <T>(data: T[] | Paginated<T>) => (Array.isArray(data) ? data : data.results);
const base = (id: number) => `/tasks/${id}/`;

/** Bucket list (backend apps.tasks). Tasks are the same in every workspace. */
export const tasksService = {
  async list(params: TaskParams = {}) {
    const { data } = await api.get<Paginated<ApiTask>>("/tasks/", { params: clean(params) });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<ApiTask>(base(id));
    return data;
  },
  async create(body: Partial<TaskInput>) {
    const { data } = await api.post<ApiTask>("/tasks/", body);
    return data;
  },
  async update(id: number, body: Partial<TaskInput>) {
    const { data } = await api.patch<ApiTask>(base(id), body);
    return data;
  },
  async remove(id: number) {
    await api.delete(base(id));
  },
  async seen(id: number) {
    await api.post(`${base(id)}seen/`);
  },
  async duplicate(id: number) {
    const { data } = await api.post<ApiTask>(`${base(id)}duplicate/`);
    return data;
  },
  async counts(params: TaskParams = {}) {
    const { data } = await api.get<ApiTaskCounts>("/tasks/counts/", { params: clean(params) });
    return data;
  },
  async badge() {
    const { data } = await api.get<ApiTaskBadge>("/tasks/badge/");
    return data;
  },
  async people() {
    const { data } = await api.get<TaskPerson[] | Paginated<TaskPerson>>("/tasks/people/");
    return plain(data);
  },
  async prefs() {
    const { data } = await api.get<ApiTaskPrefs>("/tasks/prefs/");
    return data;
  },
  async savePrefs(body: Partial<ApiTaskPrefs>) {
    const { data } = await api.patch<ApiTaskPrefs>("/tasks/prefs/", body);
    return data;
  },
  async history(id: number) {
    const { data } = await api.get<ApiTaskEvent[] | Paginated<ApiTaskEvent>>(`${base(id)}history/`);
    return plain(data);
  },

  // Checklist
  async checklist(id: number) {
    const { data } = await api.get<ApiChecklistItem[] | Paginated<ApiChecklistItem>>(`${base(id)}checklist/`);
    return plain(data);
  },
  async addItem(id: number, text: string) {
    const { data } = await api.post<ApiChecklistItem>(`${base(id)}checklist/`, { text });
    return data;
  },
  async updateItem(id: number, itemId: number, body: Partial<Pick<ApiChecklistItem, "text" | "is_done">>) {
    const { data } = await api.patch<ApiChecklistItem>(`${base(id)}checklist/${itemId}/`, body);
    return data;
  },
  async removeItem(id: number, itemId: number) {
    await api.delete(`${base(id)}checklist/${itemId}/`);
  },
  async reorderItems(id: number, ids: number[]) {
    await api.post(`${base(id)}checklist/reorder/`, { ids });
  },

  // Comments
  async comments(id: number) {
    const { data } = await api.get<ApiTaskComment[] | Paginated<ApiTaskComment>>(`${base(id)}comments/`);
    return plain(data);
  },
  async addComment(id: number, body: string, mentions: number[]) {
    const { data } = await api.post<ApiTaskComment>(`${base(id)}comments/`, { body, mentions });
    return data;
  },
  async updateComment(id: number, commentId: number, body: string, mentions: number[]) {
    const { data } = await api.patch<ApiTaskComment>(`${base(id)}comments/${commentId}/`, { body, mentions });
    return data;
  },
  async removeComment(id: number, commentId: number) {
    await api.delete(`${base(id)}comments/${commentId}/`);
  },

  // Attachments
  async attachments(id: number) {
    const { data } = await api.get<ApiTaskAttachment[] | Paginated<ApiTaskAttachment>>(`${base(id)}attachments/`);
    return plain(data);
  },
  async addAttachment(id: number, file: File) {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post<ApiTaskAttachment>(`${base(id)}attachments/`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data;
  },
  async removeAttachment(id: number, attachmentId: number) {
    await api.delete(`${base(id)}attachments/${attachmentId}/`);
  },
};

function crud<T, I>(path: string) {
  return {
    async list(params: TaskParams = {}) {
      const { data } = await api.get<T[] | Paginated<T>>(path, { params: clean({ page_size: 100, ...params }) });
      return plain(data);
    },
    async create(body: I) {
      const { data } = await api.post<T>(path, body);
      return data;
    },
    async update(id: number, body: Partial<I>) {
      const { data } = await api.patch<T>(`${path}${id}/`, body);
      return data;
    },
    async remove(id: number) {
      await api.delete(`${path}${id}/`);
    },
  };
}

export const taskBucketsService = crud<ApiTaskBucket, Pick<ApiTaskBucket, "name" | "color" | "is_archived">>("/task-buckets/");
export const taskLabelsService = crud<ApiTaskLabel, Pick<ApiTaskLabel, "name" | "color">>("/task-labels/");
