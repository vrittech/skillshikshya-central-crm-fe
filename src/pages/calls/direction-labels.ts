import type { ApiCall } from "@/types/calls-api";

export const DIRECTION_LABELS: Record<ApiCall["direction"], string> = {
  inbound: "Inbound",
  outbound: "Outbound",
  whatsapp: "WhatsApp",
};
