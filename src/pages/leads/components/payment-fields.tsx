import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Chip as PillButton } from "@/components/chips";
import { usePaymentAccounts } from "@/hooks/use-lead-config";
import { rememberAccount } from "@/lib/last-account";

export { PillButton };

/** A payment with a correction request waiting to be approved or rejected. */
export function CorrectionWaitingBadge() {
  return (
    <span className="inline-flex rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-amber-800 dark:text-amber-300">
      Correction waiting
    </span>
  );
}

/** Where the money went, as one row of chips: the active accounts from Settings. */
export function AccountChips({
  value,
  onChange,
  exclude,
  remember = true,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  /** Not offered (the payment's current account). */
  exclude?: number | null;
  /** Keep the pick as the next payment's default. */
  remember?: boolean;
}) {
  const accountsQ = usePaymentAccounts();
  const accounts = (accountsQ.data?.results ?? []).filter((a) => a.is_active && a.id !== exclude);

  // A remembered account that was switched off or removed is not offered.
  useEffect(() => {
    if (accountsQ.data && value != null && !accounts.some((a) => a.id === value)) onChange(null);
  }, [accountsQ.data, accounts, value, onChange]);

  if (accountsQ.data && accounts.length === 0) {
    return (
      <Link to="/settings?section=payment_accounts" className="text-brand text-sm font-medium hover:underline">
        Add an account
      </Link>
    );
  }

  return (
    <div role="group" aria-label="Account" className="flex flex-wrap gap-1.5">
      {accounts.map((a) => (
        <PillButton
          key={a.id}
          active={value === a.id}
          onClick={() => {
            if (remember) rememberAccount(a.id);
            onChange(a.id);
          }}
        >
          {a.name}
        </PillButton>
      ))}
    </div>
  );
}
