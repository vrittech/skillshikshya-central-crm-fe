import { useAuth } from "@/context/auth";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useAddCall } from "@/hooks/use-leads";
import { followUpIso } from "@/lib/leads-format";
import { dayFromNow, tomorrowLabel } from "@/lib/quick-times";

/**
 * One tap: an outbound call nobody picked up, with a follow-up for tomorrow
 * (Sunday when tomorrow is a Saturday). Its outcome is the Call not received
 * status, which the lead takes too. `record` resolves true once it is saved.
 */
export function useCallNotReceived(lead: { apiId?: number; primaryPhone?: string | null } | null, enabled = true) {
  const { user } = useAuth();
  const add = useAddCall(lead?.apiId, `Recorded, follow-up for ${tomorrowLabel() === "Sunday" ? "Sunday" : "tomorrow"}`);
  const statusesQ = useLeadStatuses(enabled);
  const status = statusesQ.data?.results.find(
    (s) => s.is_active && s.name.trim().toLowerCase() === "call not received",
  );

  /** `at`: when the call was (ISO); now when left out. */
  async function record(at?: string): Promise<boolean> {
    if (lead?.apiId == null) return false;
    try {
      await add.mutateAsync({
        call_timestamp: at ?? new Date().toISOString(),
        caller: user?.id ?? null,
        direction: "outbound",
        outcome: "Call not received",
        status: status?.id ?? null,
        duration_seconds: 0,
        notes: "Call not received",
        next_followup_at: followUpIso(dayFromNow(1), ""),
        phone_number: lead.primaryPhone ?? null,
      });
      return true;
    } catch {
      return false; // the hook shows the error
    }
  }

  return { record, pending: add.isPending };
}
