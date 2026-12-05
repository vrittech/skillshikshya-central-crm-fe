import { Globe, MessagesSquare, Store, Tag, Video, type LucideIcon } from "lucide-react";
import type { ApiLeadOrigin } from "@/types/leads-api";

/**
 * Where a lead came from, as the server works it out (apps/lead/origin.py):
 * only a lead marked Visited office is a Walk-in; then an online counseling
 * source; a social or chat source; the website; anything else.
 */
export interface OriginStyle {
  label: string;
  icon: LucideIcon;
  /** Pill: tinted background, text and border. */
  badge: string;
  /** Solid colour: a stripe or dot. */
  accent: string;
  /** Icon tile on the dashboard cards. */
  tile: string;
}

export const ORIGINS: Record<ApiLeadOrigin, OriginStyle> = {
  walk_in: {
    label: "Walk-in",
    icon: Store,
    badge: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
    accent: "bg-emerald-500",
    tile: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  },
  counseling: {
    label: "Online counseling",
    icon: Video,
    badge: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300",
    accent: "bg-violet-500",
    tile: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
  },
  social: {
    label: "Social",
    icon: MessagesSquare,
    badge: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-300",
    accent: "bg-sky-500",
    tile: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  },
  website: {
    label: "Website",
    icon: Globe,
    badge: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300",
    accent: "bg-slate-400",
    tile: "bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-300",
  },
  other: {
    label: "Other",
    icon: Tag,
    badge: "border-border bg-muted/60 text-muted-foreground",
    accent: "bg-neutral-300 dark:bg-neutral-600",
    tile: "bg-muted text-muted-foreground",
  },
};

/** The three the dashboard and follow-ups set apart, most important first. */
export const KEY_ORIGINS: ApiLeadOrigin[] = ["walk_in", "counseling", "social"];

export const ORIGIN_OPTIONS = (Object.keys(ORIGINS) as ApiLeadOrigin[]).map((value) => ({
  value,
  label: ORIGINS[value].label,
}));

export function isOrigin(value: unknown): value is ApiLeadOrigin {
  return typeof value === "string" && value in ORIGINS;
}
