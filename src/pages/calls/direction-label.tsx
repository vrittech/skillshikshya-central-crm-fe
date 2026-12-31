import { MessageCircle, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CallDirection } from "@/types/calls-api";

const DIRECTIONS: Record<CallDirection, { label: string; icon: typeof PhoneIncoming; tone: string }> = {
  outbound: { label: "Outbound", icon: PhoneOutgoing, tone: "text-brand" },
  inbound: { label: "Inbound", icon: PhoneIncoming, tone: "text-emerald-600" },
  whatsapp: { label: "WhatsApp", icon: MessageCircle, tone: "text-emerald-600" },
};

/** A call's direction as an icon and a word. */
export function DirectionLabel({ direction }: { direction: CallDirection }) {
  const { label, icon: Icon, tone } = DIRECTIONS[direction] ?? DIRECTIONS.outbound;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon className={cn("size-4", tone)} />
      {label}
    </span>
  );
}
