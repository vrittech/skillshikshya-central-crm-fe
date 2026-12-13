/** Bucket list: tasks shared by every workspace (backend apps.tasks). */

export type TaskStatus = "todo" | "in_progress" | "waiting" | "done" | "cancelled";
export type TaskPriority = "urgent" | "high" | "normal" | "low";
export type TaskRepeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";
export type TaskColor = "slate" | "red" | "orange" | "amber" | "green" | "teal" | "sky" | "blue" | "violet" | "pink";
export type TaskView = "mine" | "created" | "watching" | "all";
export type TaskDue = "overdue" | "today" | "tomorrow" | "week" | "later" | "none";

export const TASK_STATUSES: { value: TaskStatus; label: string; tone: string; dot: string }[] = [
  { value: "todo", label: "To do", tone: "bg-slate-500/10 text-slate-700", dot: "bg-slate-400" },
  { value: "in_progress", label: "In progress", tone: "bg-sky-500/10 text-sky-700", dot: "bg-sky-500" },
  { value: "waiting", label: "Waiting", tone: "bg-amber-500/10 text-amber-700", dot: "bg-amber-500" },
  { value: "done", label: "Done", tone: "bg-emerald-500/10 text-emerald-700", dot: "bg-emerald-500" },
  { value: "cancelled", label: "Cancelled", tone: "bg-red-500/10 text-red-600", dot: "bg-red-400" },
];
export const OPEN_STATUSES: TaskStatus[] = ["todo", "in_progress", "waiting"];

export const TASK_PRIORITIES: { value: TaskPriority; label: string; tone: string; flag: string }[] = [
  { value: "urgent", label: "Urgent", tone: "bg-red-500/10 text-red-700", flag: "text-red-600" },
  { value: "high", label: "High", tone: "bg-orange-500/10 text-orange-700", flag: "text-orange-500" },
  { value: "normal", label: "Normal", tone: "bg-slate-500/10 text-slate-600", flag: "text-slate-400" },
  { value: "low", label: "Low", tone: "bg-slate-500/5 text-slate-500", flag: "text-slate-300" },
];

export const TASK_REPEATS: { value: TaskRepeat; label: string }[] = [
  { value: "none", label: "Doesn't repeat" },
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Every working day" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
];

export const TASK_VIEWS: { value: TaskView; label: string }[] = [
  { value: "mine", label: "My tasks" },
  { value: "created", label: "Assigned by me" },
  { value: "watching", label: "Watching" },
  { value: "all", label: "Everything" },
];

export const TASK_DUES: { value: TaskDue; label: string }[] = [
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Today" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "week", label: "This week" },
  { value: "later", label: "Later" },
  { value: "none", label: "No date" },
];

/** Background, text and dot classes for a bucket or label colour. */
export const TASK_COLORS: Record<TaskColor, { chip: string; dot: string }> = {
  slate: { chip: "bg-slate-500/10 text-slate-700", dot: "bg-slate-500" },
  red: { chip: "bg-red-500/10 text-red-700", dot: "bg-red-500" },
  orange: { chip: "bg-orange-500/10 text-orange-700", dot: "bg-orange-500" },
  amber: { chip: "bg-amber-500/10 text-amber-800", dot: "bg-amber-500" },
  green: { chip: "bg-green-500/10 text-green-700", dot: "bg-green-500" },
  teal: { chip: "bg-teal-500/10 text-teal-700", dot: "bg-teal-500" },
  sky: { chip: "bg-sky-500/10 text-sky-700", dot: "bg-sky-500" },
  blue: { chip: "bg-blue-500/10 text-blue-700", dot: "bg-blue-500" },
  violet: { chip: "bg-violet-500/10 text-violet-700", dot: "bg-violet-500" },
  pink: { chip: "bg-pink-500/10 text-pink-700", dot: "bg-pink-500" },
};
export const TASK_COLOR_NAMES = Object.keys(TASK_COLORS) as TaskColor[];

export interface TaskPerson {
  id: number;
  name: string;
}

export interface ApiTaskLabel {
  id: number;
  name: string;
  color: TaskColor;
}

export interface ApiTaskBucket {
  id: number;
  name: string;
  color: TaskColor;
  is_archived: boolean;
  position: number;
  open_count: number;
  done_count: number;
  created_by?: number | null;
}

export interface ApiTask {
  id: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  /** "HH:MM:SS" or "HH:MM". */
  due_time: string | null;
  is_overdue: boolean;
  remind_at: string | null;
  repeat: TaskRepeat;
  repeated_from: number | null;
  bucket: number | null;
  bucket_name: string | null;
  bucket_color: TaskColor | null;
  labels: ApiTaskLabel[];
  assignees: (TaskPerson & { seen: boolean })[];
  watchers: TaskPerson[];
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  completed_by_name: string | null;
  lead: number | null;
  lead_name: string | null;
  lead_workspace: string | null;
  lead_workspace_name: string | null;
  checklist_total: number;
  checklist_done: number;
  comments_count: number;
  attachments_count: number;
  my_role: "creator" | "assignee" | "watcher" | "manager" | null;
  can_edit: boolean;
  can_update: boolean;
  is_new: boolean;
  /** Set on the answer to finishing a repeating task: the next one. */
  next_task?: number | null;
}

export interface TaskInput {
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;
  start_date: string | null;
  due_date: string | null;
  due_time: string | null;
  remind_at: string | null;
  repeat: TaskRepeat;
  bucket: number | null;
  labels: number[];
  assignees: number[];
  watchers: number[];
  lead: number | null;
  /** On create only. */
  checklist?: string[];
}

export interface ApiTaskCounts {
  total: number;
  by_status: Record<TaskStatus, number>;
  by_priority: Record<TaskPriority, number>;
  by_due: Record<TaskDue, number>;
}

export interface ApiTaskBadge {
  open: number;
  overdue: number;
  today: number;
  new: number;
}

export interface ApiChecklistItem {
  id: number;
  text: string;
  is_done: boolean;
  done_by_name: string | null;
  done_at: string | null;
  position: number;
}

export interface ApiTaskComment {
  id: number;
  body: string;
  author: number | null;
  author_name: string | null;
  mentions: TaskPerson[];
  created_at: string;
  edited_at: string | null;
}

export interface ApiTaskAttachment {
  id: number;
  name: string;
  size: number;
  content_type: string;
  url: string;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  created_at: string;
}

export interface ApiTaskEvent {
  id: number;
  kind: string;
  field: string;
  before: string;
  after: string;
  note: string;
  actor_name: string | null;
  created_at: string;
}

export interface ApiTaskPrefs {
  email_on_assign: boolean;
  email_on_due: boolean;
  daily_summary: boolean;
}
