import { useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { MonthPicker } from "@/components/month-picker";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useMoneySummary } from "@/hooks/use-b2b-work";
import { money, thisMonth } from "@/lib/b2b";
import { cn } from "@/lib/utils";
import { EXPENSE_CATEGORIES } from "@/types/b2b";

const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });

function Card({ label, value, sub, to, tone }: { label: string; value?: string; sub?: string; to?: string; tone?: string }) {
  const body = (
    <>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className={cn("text-lg font-semibold tabular-nums", tone)}>{value != null ? money(value) : <Skeleton className="h-6 w-24" />}</dd>
      {sub && <dd className="text-muted-foreground text-xs">{sub}</dd>}
    </>
  );
  return to ? (
    <Link to={to} className="bg-card hover:bg-accent/40 rounded-lg border p-4">
      {body}
    </Link>
  ) : (
    <div className="bg-card rounded-lg border p-4">{body}</div>
  );
}

/** B2B money in and out: received for trainings, paid to mentors, expenses, and what is still owed. */
export default function MoneyPage() {
  const { can } = useRole();
  const [month, setMonth] = useState<string | null>(thisMonth());
  const q = useMoneySummary({ month: month ?? undefined });
  const s = q.data;
  const net = Number(s?.net ?? 0);
  const categories = s
    ? EXPENSE_CATEGORIES.map((c) => ({ ...c, amount: Number(s.expenses_by_category[c.value] ?? 0) }))
        .filter((c) => c.amount > 0)
        .sort((a, b) => b.amount - a.amount)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Money</h1>
        <div className="flex flex-wrap items-center gap-2">
          {month != null ? (
            <MonthPicker value={month} onChange={setMonth} />
          ) : (
            <Chip active onClick={() => setMonth(thisMonth())}>
              All time
            </Chip>
          )}
          {month != null && (
            <Chip active={false} onClick={() => setMonth(null)}>
              All time
            </Chip>
          )}
        </div>
      </div>

      <section className="space-y-2">
        <h2 className="font-headline text-sm font-semibold">{month ? monthLabel(month) : "All time"}</h2>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card label="Received" value={s?.received} sub={s && Number(s.tds) ? `TDS ${money(s.tds)}` : undefined} />
          <Card label="Paid to mentors" value={s?.mentor_paid} />
          <Card label="Expenses paid" value={s?.expenses_paid} />
          <Card label="Net" value={s?.net} tone={net < 0 ? "text-destructive" : net > 0 ? "text-emerald-700" : undefined} />
        </dl>
      </section>

      <section className="space-y-2">
        <h2 className="font-headline text-sm font-semibold">Still owed</h2>
        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Card
            label="Owed to us"
            value={s?.owed_to_us}
            to={can("trainings.view") ? "/trainings" : undefined}
            tone={Number(s?.owed_to_us) > 0 ? "text-amber-700" : undefined}
          />
          <Card
            label="Mentors to pay"
            value={s?.mentors_to_pay}
            to={can("trainings.view") ? "/mentors" : undefined}
            tone={Number(s?.mentors_to_pay) > 0 ? "text-amber-700" : undefined}
          />
          <Card
            label="Expenses to pay"
            value={s?.expenses_to_pay}
            to={can("expenses.view") ? "/expenses?status=to_pay" : undefined}
            tone={Number(s?.expenses_to_pay) > 0 ? "text-amber-700" : undefined}
          />
        </dl>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="bg-card space-y-3 rounded-lg border p-5">
          <h2 className="font-headline text-sm font-semibold">Trainings{s ? ` · ${s.trainings.count}` : ""}</h2>
          {s ? (
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground text-xs">Total</dt>
                <dd className="font-medium tabular-nums">{money(s.trainings.total)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Margin</dt>
                <dd className="font-medium tabular-nums">{money(s.trainings.margin)}</dd>
              </div>
            </dl>
          ) : (
            <Skeleton className="h-10 w-full" />
          )}
          <h2 className="font-headline pt-2 text-sm font-semibold">Expenses</h2>
          {!s ? (
            <Skeleton className="h-16 w-full" />
          ) : categories.length === 0 ? (
            <p className="text-muted-foreground text-sm">No expenses.</p>
          ) : (
            <ul className="divide-border divide-y text-sm">
              {categories.map((c) => (
                <li key={c.value} className="flex items-center justify-between py-1.5">
                  <span>{c.label}</span>
                  <span className="tabular-nums">{money(c.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-card overflow-hidden rounded-lg border">
          <h2 className="font-headline border-b px-5 py-3 text-sm font-semibold">By month</h2>
          {!s ? (
            <div className="p-4">
              <Skeleton className="h-40 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Spent</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...s.months].reverse().map((m) => {
                  const n = Number(m.received) - Number(m.spent);
                  return (
                    <TableRow
                      key={m.month}
                      className={cn("cursor-pointer", m.month === month && "bg-accent/50")}
                      onClick={() => setMonth(m.month)}
                    >
                      <TableCell className="text-sm">{monthLabel(m.month)}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{Number(m.received) ? money(m.received) : "—"}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{Number(m.spent) ? money(m.spent) : "—"}</TableCell>
                      <TableCell className={cn("text-right text-sm tabular-nums", n < 0 && "text-destructive")}>
                        {n ? money(n) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </section>
      </div>
    </div>
  );
}
