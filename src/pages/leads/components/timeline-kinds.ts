/** Icon and colour for each kind of activity item. */
import {
  Bell,
  CalendarClock,
  FileText,
  GraduationCap,
  Layers,
  Mic,
  MonitorSmartphone,
  PhoneCall,
  StickyNote,
  UserRound,
  Wallet,
  Waypoints,
} from "lucide-react";
import type { ApiTimelineKind } from "@/types/leads-api";

export const ICONS: Record<ApiTimelineKind, React.ComponentType<{ className?: string }>> = {
  lead: UserRound,
  enquiry: Waypoints,
  call: PhoneCall,
  note: StickyNote,
  follow_up: CalendarClock,
  voice_note: Mic,
  enrollment: GraduationCap,
  batch: Layers,
  money: Wallet,
  teams: MonitorSmartphone,
  reminder: Bell,
  document: FileText,
};

export const TONES: Partial<Record<ApiTimelineKind, string>> = {
  enquiry: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  call: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
  follow_up: "bg-brand-fixed-dim/25 text-brand-container",
  voice_note: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  enrollment: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  batch: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  money: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  teams: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
};
