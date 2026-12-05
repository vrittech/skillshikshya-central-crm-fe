const KEY = "payments.last-account";

/** The account picked last time, so the usual one is already chosen. */
export function lastAccount(): number | null {
  const v = Number(localStorage.getItem(KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function rememberAccount(id: number) {
  localStorage.setItem(KEY, String(id));
}
