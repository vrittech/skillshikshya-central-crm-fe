import { useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import { Chip as PillButton } from "@/components/chips";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { rememberAccount } from "@/lib/last-account";

export { PillButton };

/** Where the money went, as one row of chips: the active accounts from Settings. */
export function AccountChips({
  value,
  onChange,
  exclude,
  remember = true,
  keepUnavailable = false,
  currentName,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  /** Not offered (the payment's current account). */
  exclude?: number | null;
  /** Keep the pick as the next payment's default. */
  remember?: boolean;
  /**
   * Keep a current account that has since been switched off visible as the
   * selected chip, instead of clearing it. Correction requests need this:
   * the payment starts on that account and an unchanged field is not sent.
   */
  keepUnavailable?: boolean;
  /** Name to show when the current account is no longer in the active list. */
  currentName?: string;
}) {
  const accountsQ = usePaymentAccounts();
  const all = useMemo(() => accountsQ.data?.results ?? [], [accountsQ.data]);

  // Active accounts offered, plus the current account kept visible when it was
  // switched off (keepUnavailable). Memoized so the useEffect below doesn't
  // fire on every render.
  const shown = useMemo(() => {
    const accounts = all.filter((a) => a.is_active && a.id !== exclude);
    const unavailable =
      keepUnavailable && value != null && !accounts.some((a) => a.id === value)
        ? {
            id: value,
            name: currentName || all.find((a) => a.id === value)?.name || `Account #${value}`,
          }
        : null;
    return unavailable ? [unavailable, ...accounts] : accounts;
  }, [all, exclude, keepUnavailable, value, currentName]);

  // A remembered account that was switched off or removed is not offered.
  useEffect(() => {
    if (accountsQ.data && value != null && !shown.some((a) => a.id === value)) onChange(null);
  }, [accountsQ.data, shown, value, onChange]);

  if (accountsQ.data && shown.length === 0) {
    return (
      <Link to="/settings?section=payment_accounts" className="text-brand text-sm font-medium hover:underline">
        Add an account
      </Link>
    );
  }

  return (
    <div role="group" aria-label="Account" className="flex flex-wrap gap-1.5">
      {shown.map((a) => (
        <PillButton
          key={a.id}
          active={value === a.id}
          onClick={() => {
            if (remember) rememberAccount(a.id);
            onChange(a.id);
          }}
        >
          {a.name}
          {"is_active" in a && !a.is_active ? " (inactive)" : ""}
        </PillButton>
      ))}
    </div>
  );
}
