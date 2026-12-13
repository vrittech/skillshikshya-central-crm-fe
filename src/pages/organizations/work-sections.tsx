import { Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useExpenses, useTrainings, useVisits } from "@/hooks/use-b2b-work";
import { expenseCategoryLabel, hoursText, money, visitKindLabel, visitModeLabel } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { TrainingSheet, TrainingStatusPill } from "@/pages/trainings/training-sheet";
import { ExpenseDialog } from "@/pages/expenses/expense-dialog";
import type { ApiExpense, ApiVisit } from "@/types/b2b";
import type { ApiLead } from "@/types/leads-api";
import { TrainingDialog } from "./training-dialog";
import { VisitDialog } from "./visit-dialog";

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="gap-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-headline text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

/** The organization's trainings with their money; one opens in the side panel. */
export function TrainingsSection({ org }: { org: ApiLead }) {
  const { can } = useRole();
  const q = useTrainings({ lead: org.id, page_size: 50 });
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const rows = q.data?.results ?? [];
  const live = rows.filter((t) => t.status !== "cancelled");
  const total = live.reduce((n, t) => n + Number(t.total), 0);
  const due = live.reduce((n, t) => n + Number(t.due), 0);

  return (
    <Section
      title={`Trainings${rows.length ? ` · ${rows.length}` : ""}`}
      action={
        can("trainings.add") && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus /> Add
          </Button>
        )
      }
    >
      {q.isLoading ? (
        <Skeleton className="h-14 w-full" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">No trainings yet.</p>
      ) : (
        <>
          <ul className="divide-border divide-y rounded-lg border">
            {rows.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setOpen(t.id)}
                  className="hover:bg-accent/50 flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{t.title}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        t.hours && `${hoursText(t.hours)} h`,
                        t.end_date && `Completed ${formatDate(t.end_date)}`,
                        t.mentor_names.length > 0 && t.mentor_names.join(", "),
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs tabular-nums">
                    <p className="text-sm font-medium">{money(t.total)}</p>
                    {Number(t.due) > 0 && t.status !== "cancelled" ? (
                      <p className="text-amber-700">Due {money(t.due)}</p>
                    ) : (
                      <p className="text-muted-foreground">{Number(t.received) > 0 ? "Paid" : ""}</p>
                    )}
                  </div>
                  <TrainingStatusPill status={t.status} />
                </button>
              </li>
            ))}
          </ul>
          {live.length > 1 && (
            <p className="text-muted-foreground text-right text-xs tabular-nums">
              {money(total)} in all{due > 0 && ` · ${money(due)} due`}
            </p>
          )}
        </>
      )}
      <TrainingDialog open={adding} onClose={() => setAdding(false)} lead={org} onSaved={(t) => setOpen(t.id)} />
      <TrainingSheet trainingId={open} onClose={() => setOpen(null)} />
    </Section>
  );
}

/** Meetings, workshops, MOUs… with the organization, newest first. */
export function VisitsSection({ org }: { org: ApiLead }) {
  const { can } = useRole();
  const q = useVisits({ lead: org.id, page_size: 50 });
  const [dialog, setDialog] = useState<{ visit: ApiVisit | null } | null>(null);
  const rows = q.data?.results ?? [];
  const canEdit = can("visits.edit");

  return (
    <Section
      title={`Visits${q.data?.count ? ` · ${q.data.count}` : ""}`}
      action={
        can("visits.add") && (
          <Button size="sm" variant="outline" onClick={() => setDialog({ visit: null })}>
            <Plus /> Add
          </Button>
        )
      }
    >
      {q.isLoading ? (
        <Skeleton className="h-14 w-full" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">No visits yet.</p>
      ) : (
        <ul className="divide-border divide-y rounded-lg border">
          {rows.map((v) => (
            <li key={v.id}>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => setDialog({ visit: v })}
                className="hover:bg-accent/50 flex w-full items-start gap-3 px-3 py-2.5 text-left enabled:cursor-pointer"
              >
                <span className="text-muted-foreground w-20 shrink-0 pt-0.5 text-xs tabular-nums">{formatDate(v.date)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {visitKindLabel(v.kind)}
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      · {[visitModeLabel(v.mode), v.contact_name || v.met, v.training_title].filter(Boolean).join(" · ")}
                    </span>
                  </p>
                  {v.notes && <p className="text-muted-foreground line-clamp-2 text-xs">{v.notes}</p>}
                  {v.team_names.length > 0 && (
                    <p className="text-muted-foreground text-xs">
                      {v.team_names.join(", ")}
                      {v.rider_names.length > 0 && ` · Ride: ${v.rider_names.join(", ")}`}
                      {Number(v.expense_total ?? 0) > 0 && ` · Spent ${money(v.expense_total)}`}
                    </p>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <VisitDialog open={dialog != null} onClose={() => setDialog(null)} lead={org} visit={dialog?.visit} />
    </Section>
  );
}

/** Money spent on the organization: sponsorships, trips, fuel… (those of a training too). */
export function ExpensesSection({ org }: { org: ApiLead }) {
  const { can } = useRole();
  const q = useExpenses({ lead: org.id, page_size: 50 });
  const [dialog, setDialog] = useState<{ expense: ApiExpense | null } | null>(null);
  const rows = q.data?.results ?? [];
  const total = rows.reduce((n, x) => n + Number(x.amount), 0);
  const canEdit = can("expenses.edit");

  return (
    <Section
      title={`Expenses${q.data?.count ? ` · ${q.data.count}` : ""}`}
      action={
        can("expenses.add") && (
          <Button size="sm" variant="outline" onClick={() => setDialog({ expense: null })}>
            <Plus /> Add
          </Button>
        )
      }
    >
      {q.isLoading ? (
        <Skeleton className="h-14 w-full" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground py-4 text-center text-sm">No expenses yet.</p>
      ) : (
        <>
          <ul className="divide-border divide-y rounded-lg border">
            {rows.map((x) => (
              <li key={x.id}>
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => setDialog({ expense: x })}
                  className="hover:bg-accent/50 flex w-full items-center gap-3 px-3 py-2.5 text-left enabled:cursor-pointer"
                >
                  <span className="text-muted-foreground w-20 shrink-0 text-xs tabular-nums">{formatDate(x.date)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{x.title}</p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        expenseCategoryLabel(x.category),
                        x.training_title,
                        x.visit_date && `Visit ${formatDate(x.visit_date)}`,
                        x.vendor,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs tabular-nums">
                    <p className="text-sm font-medium">{money(x.amount)}</p>
                    {x.status === "to_pay" ? <p className="text-amber-700">To pay</p> : <p className="text-muted-foreground">Paid</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {rows.length > 1 && <p className="text-muted-foreground text-right text-xs tabular-nums">{money(total)} in all</p>}
        </>
      )}
      <ExpenseDialog
        open={dialog != null}
        onClose={() => setDialog(null)}
        expense={dialog?.expense}
        preset={dialog?.expense ? undefined : { lead: { id: org.id, name: org.full_name } }}
      />
    </Section>
  );
}
