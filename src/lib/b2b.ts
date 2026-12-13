/** B2B helpers: money, VAT/TDS math as the backend does it, labels. */
import { formatDateToNepalIso, formatNPR } from "@/lib/leads-format";
import {
  EXPENSE_CATEGORIES,
  TRAINING_STATUSES,
  TRAINING_VAT,
  VISIT_KINDS,
  VISIT_MODES,
  type ExpenseCategory,
  type TrainingStatus,
  type TrainingVat,
  type VisitKind,
  type VisitMode,
} from "@/types/b2b";

export const VAT_PERCENT = 13;
export const DEFAULT_TDS_PERCENT = "1.5";
export const IN_HOUSE_HOURLY_RATE = 800;

export const money = (v: string | number | null | undefined) => formatNPR(Math.round(Number(v ?? 0) * 100) / 100);

/** Today in Nepal, as YYYY-MM-DD. */
export const todayIso = () => formatDateToNepalIso(new Date()).slice(0, 10);
export const daysAgoIso = (n: number) => formatDateToNepalIso(new Date(Date.now() - n * 86_400_000)).slice(0, 10);
export const thisMonth = () => todayIso().slice(0, 7);

const round = (n: number) => Math.round(n * 100) / 100;

/** Taxable, VAT, total and the TDS they hold back, from the agreed price. */
export function priceOf(amount: number, vat: TrainingVat, tdsPercent: number) {
  const rate = VAT_PERCENT / 100;
  const taxable = vat === "included" ? amount / (1 + rate) : amount;
  const vatAmount = vat === "none" ? 0 : vat === "included" ? amount - taxable : taxable * rate;
  const total = taxable + vatAmount;
  const tds = (taxable * tdsPercent) / 100;
  return { taxable: round(taxable), vat: round(vatAmount), total: round(total), tds: round(tds), inHand: round(total - tds) };
}

const labelIn = <T extends string>(list: { value: T; label: string }[], v: T | null | undefined) =>
  list.find((x) => x.value === v)?.label ?? "—";
export const visitKindLabel = (v: VisitKind | null | undefined) => labelIn(VISIT_KINDS, v);
export const visitModeLabel = (v: VisitMode | null | undefined) => labelIn(VISIT_MODES, v);
export const vatLabel = (v: TrainingVat | null | undefined) => labelIn(TRAINING_VAT, v);
export const expenseCategoryLabel = (v: ExpenseCategory | null | undefined) => labelIn(EXPENSE_CATEGORIES, v);
export const trainingStatusOf = (v: TrainingStatus) => TRAINING_STATUSES.find((s) => s.value === v) ?? TRAINING_STATUSES[0];

/** Hours as typed ("36", "1.5"); blank is null. */
export const hoursText = (v: string | null | undefined) => (v == null || v === "" ? "" : String(Number(v)));

/** The stage named like this (case and spacing ignored). */
export function stageNamed<T extends { name: string }>(stages: T[], name: string): T | undefined {
  const key = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return stages.find((s) => key(s.name) === key(name));
}
