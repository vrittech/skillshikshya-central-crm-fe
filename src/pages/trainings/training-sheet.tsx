import { CheckCircle2, MoreHorizontal, PencilLine, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import {
  useDeleteExpense,
  useDeleteMentorCost,
  useDeleteTraining,
  useDeleteTrainingPayment,
  useExpenses,
  useMentorCosts,
  useSaveExpense,
  useSaveMentorCost,
  useTraining,
  useTrainingPayments,
  useVisits,
} from "@/hooks/use-b2b-work";
import { expenseCategoryLabel, hoursText, money, todayIso, trainingStatusOf, vatLabel, visitKindLabel } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { TrainingDialog } from "@/pages/organizations/training-dialog";
import { ExpenseDialog } from "@/pages/expenses/expense-dialog";
import type { ApiExpense, ApiMentorCost, ApiTraining, ApiTrainingPayment } from "@/types/b2b";
import { MentorCostDialog } from "./mentor-cost-dialog";
import { TrainingPaymentDialog } from "./payment-dialog";

export function TrainingStatusPill({ status }: { status: ApiTraining["status"] }) {
  const s = trainingStatusOf(status);
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", s.tone)}>{s.label}</span>;
}

function Block({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-headline text-sm font-semibold">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

/** One training: its money, the payments received, the mentors and the sessions. */
export function TrainingSheet({ trainingId, onClose }: { trainingId: number | null; onClose: () => void }) {
  return (
    <Sheet open={trainingId != null} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-xl" aria-describedby={undefined}>
        {trainingId != null && <TrainingPanel id={trainingId} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function TrainingPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const { can } = useRole();
  const canEdit = can("trainings.edit");
  const q = useTraining(id);
  const paymentsQ = useTrainingPayments(id);
  const costsQ = useMentorCosts({ training: id, page_size: 100 });
  const visitsQ = useVisits({ training: id, page_size: 100 }, can("visits.view"));
  const expensesQ = useExpenses({ training: id, page_size: 100 }, can("expenses.view"));
  const saveExpense = useSaveExpense();
  const removeExpense = useDeleteExpense();
  const [expense, setExpense] = useState<{ row: ApiExpense | null } | null>(null);
  const removeTraining = useDeleteTraining();
  const removePayment = useDeleteTrainingPayment(id);
  const removeCost = useDeleteMentorCost();
  const saveCost = useSaveMentorCost();
  const [editing, setEditing] = useState(false);
  const [payment, setPayment] = useState<{ row: ApiTrainingPayment | null } | null>(null);
  const [cost, setCost] = useState<{ row: ApiMentorCost | null } | null>(null);
  const [confirm, setConfirm] = useState<null | { title: string; run: () => void }>(null);

  const t = q.data;
  if (!t) {
    return (
      <div className="space-y-3 p-5">
        <SheetTitle className="sr-only">Training</SheetTitle>
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-28 w-full" />
      </div>
    );
  }
  const payments = paymentsQ.data ?? [];
  const costs = costsQ.data?.results ?? [];
  const visits = visitsQ.data?.results ?? [];
  const expenses = expensesQ.data?.results ?? [];
  const facts: [string, string, string?][] = [
    ["Total", money(t.total), t.vat === "none" ? "No VAT" : `${money(t.taxable)} + VAT ${money(t.vat_amount)}`],
    ["Received", money(t.received), Number(t.tds_deducted) ? `TDS ${money(t.tds_deducted)}` : undefined],
    ["Due", money(t.due), undefined],
    ["Mentors", money(t.mentor_cost), Number(t.mentor_to_pay) ? `${money(t.mentor_to_pay)} to pay` : undefined],
    ...(Number(t.expenses ?? 0) > 0
      ? [["Expenses", money(t.expenses), Number(t.expenses_to_pay) ? `${money(t.expenses_to_pay)} to pay` : undefined] as [string, string, string?]]
      : []),
    ["Margin", money(t.margin), "Before VAT, less costs"],
  ];

  return (
    <>
      <SheetHeader className="pr-14">
        <Link to={`/leads/${t.lead}`} onClick={onClose} className="text-muted-foreground text-sm hover:underline">
          {t.lead_name}
        </Link>
        <SheetTitle className="text-lg">{t.title}</SheetTitle>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <TrainingStatusPill status={t.status} />
          <span className="text-muted-foreground">
            {[
              t.hours && `${hoursText(t.hours)} h`,
              t.days && `${t.days} days`,
              vatLabel(t.vat),
              t.end_date ? `Completed ${formatDate(t.end_date)}` : t.start_date && `Starts ${formatDate(t.start_date)}`,
              t.contact_name,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {(canEdit || (can("trainings.delete") && t.payments_count === 0)) && (
          <div className="flex gap-2 pt-2">
            {canEdit && (
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                <PencilLine /> Edit
              </Button>
            )}
            {/* A training with payments stays: remove its payments first. */}
            {can("trainings.delete") && t.payments_count === 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                onClick={() =>
                  setConfirm({
                    title: `Remove ${t.title}?`,
                    run: () => removeTraining.mutate(t.id, { onSuccess: onClose }),
                  })
                }
              >
                <Trash2 /> Remove
              </Button>
            )}
          </div>
        )}
      </SheetHeader>
      <SheetBody className="space-y-6">
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {facts.map(([label, value, sub]) => (
            <div key={label} className="bg-surface-container-low rounded-lg border p-3">
              <dt className="text-muted-foreground text-xs">{label}</dt>
              <dd className={cn("font-semibold tabular-nums", label === "Due" && Number(t.due) > 0 && "text-amber-700")}>{value}</dd>
              {sub && <dd className="text-muted-foreground text-[11px]">{sub}</dd>}
            </div>
          ))}
        </dl>

        <Block
          title="Payments received"
          action={
            canEdit && (
              <Button size="sm" variant="outline" onClick={() => setPayment({ row: null })}>
                <Plus /> Record payment
              </Button>
            )
          }
        >
          {payments.length === 0 ? (
            <p className="text-muted-foreground text-sm">No payments yet.</p>
          ) : (
            <ul className="divide-border divide-y rounded-lg border">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium tabular-nums">
                      {money(p.amount)}
                      {Number(p.tds) > 0 && <span className="text-muted-foreground font-normal"> + TDS {money(p.tds)}</span>}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[formatDate(p.date), p.account_name, p.reference, p.note].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {canEdit && (
                    <RowMenu
                      onEdit={() => setPayment({ row: p })}
                      onRemove={() => setConfirm({ title: `Remove the payment of ${money(p.amount)}?`, run: () => removePayment.mutate(p.id) })}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block
          title="Mentors"
          action={
            canEdit && (
              <Button size="sm" variant="outline" onClick={() => setCost({ row: null })}>
                <Plus /> Add mentor
              </Button>
            )
          }
        >
          {costs.length === 0 ? (
            <p className="text-muted-foreground text-sm">No mentors yet.</p>
          ) : (
            <ul className="divide-border divide-y rounded-lg border">
              {costs.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {c.mentor_name}
                      {c.in_house && <span className="text-muted-foreground font-normal"> · In-house</span>}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {[
                        c.topic,
                        c.hours && `${hoursText(c.hours)} h`,
                        c.in_house ? `Cost ${money(c.estimate)}` : c.amount != null && `Fee ${money(c.amount)}`,
                        Number(c.fuel) > 0 && `Fuel ${money(c.fuel)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {Number(c.payable) > 0 &&
                    (c.status === "paid" ? (
                      <span className="text-xs whitespace-nowrap text-emerald-700">Paid {c.paid_on ? formatDate(c.paid_on) : ""}</span>
                    ) : canEdit ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={saveCost.isPending && saveCost.variables?.id === c.id}
                        onClick={() => saveCost.mutate({ id: c.id, body: { status: "paid", paid_on: todayIso() } })}
                      >
                        <CheckCircle2 /> Pay {money(c.payable)}
                      </Button>
                    ) : (
                      <span className="text-xs whitespace-nowrap text-amber-700">To pay {money(c.payable)}</span>
                    ))}
                  {canEdit && (
                    <RowMenu
                      onEdit={() => setCost({ row: c })}
                      onRemove={() => setConfirm({ title: `Remove ${c.mentor_name} from this training?`, run: () => removeCost.mutate(c.id) })}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Block>

        {can("expenses.view") && (
          <Block
            title="Expenses"
            action={
              can("expenses.add") && (
                <Button size="sm" variant="outline" onClick={() => setExpense({ row: null })}>
                  <Plus /> Add expense
                </Button>
              )
            }
          >
            {expenses.length === 0 ? (
              <p className="text-muted-foreground text-sm">No expenses yet.</p>
            ) : (
              <ul className="divide-border divide-y rounded-lg border">
                {expenses.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {x.title}
                        <span className="text-muted-foreground font-normal"> · {money(x.amount)}</span>
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {[formatDate(x.date), expenseCategoryLabel(x.category), x.vendor, x.spent_by_name].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    {x.status === "paid" ? (
                      <span className="text-xs whitespace-nowrap text-emerald-700">Paid {x.paid_on ? formatDate(x.paid_on) : ""}</span>
                    ) : can("expenses.edit") ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={saveExpense.isPending && saveExpense.variables?.id === x.id}
                        onClick={() => saveExpense.mutate({ id: x.id, body: { status: "paid", paid_on: todayIso() } })}
                      >
                        <CheckCircle2 /> Pay
                      </Button>
                    ) : (
                      <span className="text-xs whitespace-nowrap text-amber-700">To pay</span>
                    )}
                    {can("expenses.edit") && (
                      <RowMenu
                        onEdit={() => setExpense({ row: x })}
                        onRemove={() => setConfirm({ title: `Remove ${x.title}?`, run: () => removeExpense.mutate(x.id) })}
                        canRemove={can("expenses.delete")}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Block>
        )}

        {can("visits.view") && (
          <Block title="Sessions">
            {visits.length === 0 ? (
              <p className="text-muted-foreground text-sm">No visits linked.</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {visits.map((v) => (
                  <li key={v.id} className="flex gap-2">
                    <span className="text-muted-foreground w-24 shrink-0 tabular-nums">{formatDate(v.date)}</span>
                    <span>
                      {visitKindLabel(v.kind)}
                      {v.team_names.length > 0 && <span className="text-muted-foreground"> · {v.team_names.join(", ")}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Block>
        )}

        {t.notes && (
          <Block title="Notes">
            <p className="text-sm whitespace-pre-line">{t.notes}</p>
          </Block>
        )}
      </SheetBody>

      <TrainingDialog open={editing} onClose={() => setEditing(false)} training={t} />
      <TrainingPaymentDialog training={t} payment={payment?.row} open={payment != null} onClose={() => setPayment(null)} />
      <MentorCostDialog training={t} cost={cost?.row} open={cost != null} onClose={() => setCost(null)} />
      <ExpenseDialog
        open={expense != null}
        onClose={() => setExpense(null)}
        expense={expense?.row}
        preset={{ lead: { id: t.lead, name: t.lead_name }, training: { id: t.id, title: t.title } }}
      />
      <AlertDialog open={confirm != null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                confirm?.run();
                setConfirm(null);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function RowMenu({ onEdit, onRemove, canRemove = true }: { onEdit: () => void; onRemove: () => void; canRemove?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" aria-label="More">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={onEdit}>
          <PencilLine /> Edit
        </DropdownMenuItem>
        {canRemove && (
          <DropdownMenuItem variant="destructive" onSelect={onRemove}>
            <Trash2 /> Remove
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
