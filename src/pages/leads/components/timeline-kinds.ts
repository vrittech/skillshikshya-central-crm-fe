/** Icon and colour for each kind of activity item. */
import {
  Bell,
  Contact,
  CalendarClock,
  FileText,
  GraduationCap,
  Layers,
  MapPin,
  Mail,
  Mic,
  MonitorSmartphone,
  PhoneCall,
  Presentation,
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
  email: Mail,
  contact: Contact,
  visit: MapPin,
  training: Presentation,
};

export const TONES: Partial<Record<ApiTimelineKind, string>> = {
  enquiry: "bg-violet-500/10 text-violet-600",
  call: "bg-sky-500/10 text-sky-600",
  follow_up: "bg-brand-fixed-dim/25 text-brand-container",
  voice_note: "bg-rose-500/10 text-rose-600",
  enrollment: "bg-emerald-500/10 text-emerald-600",
  batch: "bg-amber-500/10 text-amber-600",
  money: "bg-emerald-500/10 text-emerald-600",
  teams: "bg-indigo-500/10 text-indigo-600",
  email: "bg-cyan-500/10 text-cyan-600",
  contact: "bg-orange-500/10 text-orange-600",
  visit: "bg-teal-500/10 text-teal-600",
  training: "bg-emerald-500/10 text-emerald-600",
};
