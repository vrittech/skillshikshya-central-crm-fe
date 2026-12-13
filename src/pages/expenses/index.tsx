import { CheckCircle2, Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { MonthPicker } from "@/components/month-picker";
import { EmptyState } from "@/components/states/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useExpenseSummary, useExpenses, useSaveExpense } from "@/hooks/use-b2b-work";
import { expenseCategoryLabel, money, thisMonth, todayIso } from "@/lib/b2b";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { EXPENSE_CATEGORIES, type ApiExpense, type ExpenseCategory, type ExpenseStatus } from "@/types/b2b";
import { ExpenseDialog } from "./expense-dialog";

const isStatus = (v: string | null): v is ExpenseStatus => v === "to_pay" || v === "paid";

/** Every expense, a month at a time: sponsorships, trips, fuel, software… */
export default function ExpensesPage() {
  const { can } = useRole();
  const [params] = useSearchParams();
  const statusParam = params.get("status");
  // ?status=to_pay (from the Money page) opens on what is still to pay, every month.
  const [month, setMonth] = useState<string | null>(isStatus(statusParam) ? null : thisMonth());
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [status, setStatus] = useState<ExpenseStatus | null>(isStatus(statusParam) ? statusParam : null);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dialog, setDialog] = useState<{ expense: ApiExpense | null } | null>(null);
  const save = useSaveExpense();

  useEffect(() => setPage(1), [month, category, status, search, pageSize]);

  const filters = useMemo(() => ({ month: month ?? undefined, search: search || undefined }), [month, search]);
  const summaryQ = useExpenseSummary({ ...filters, category: category ?? undefined });
  const categoriesQ = useExpenseSummary(filters);
  const listQ = useExpenses({ ...filters, category: category ?? undefined, status: status ?? undefined, page, page_size: pageSize });
  const rows = listQ.data?.results ?? [];
  const s = summaryQ.data;
  const byCategory = categoriesQ.data?.by_category;
  const all = categoriesQ.data?.total;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Expenses</h1>
        {can("expenses.add") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setDialog({ expense: null })}>
            <Plus /> Add expense
          </Button>
        )}
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {(
          [
            ["Total", s?.total],
            ["Paid", s?.paid],
            ["To pay", s?.to_pay],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="bg-card rounded-lg border p-4">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className={cn("text-lg font-semibold tabular-nums", label === "To pay" && Number(value) > 0 && "text-amber-700")}>
              {s ? money(value) : <Skeleton className="h-6 w-24" />}
            </dd>
          </div>
        ))}
      </dl>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="space-y-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            {month != null ? (
              <MonthPicker value={month} onChange={setMonth} />
            ) : (
              <Chip active onClick={() => setMonth(thisMonth())}>
                All months
              </Chip>
            )}
            {month != null && (
              <Chip active={false} onClick={() => setMonth(null)}>
                All months
              </Chip>
            )}
            <div className="relative min-w-56 flex-1">
              <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search what, paid to, organization or note"
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Category">
            <Chip active={category == null} onClick={() => setCategory(null)}>
              All {all != null ? `· ${money(all)}` : ""}
            </Chip>
            {EXPENSE_CATEGORIES.filter((c) => !byCategory || Number(byCategory[c.value]) > 0 || category === c.value).map((c) => (
              <Chip key={c.value} active={category === c.value} onClick={() => setCategory(category === c.value ? null : c.value)}>
                {c.label}
                {byCategory && ` · ${money(byCategory[c.value])}`}
              </Chip>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Status">
            {(
              [
                [null, "Paid and to pay"],
                ["to_pay", "To pay"],
                ["paid", "Paid"],
              ] as const
            ).map(([value, label]) => (
              <Chip key={label} active={status === value} onClick={() => setStatus(value)}>
                {label}
              </Chip>
            ))}
          </div>
        </div>

        {listQ.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={search || category || status ? "No expenses match" : month ? "No expenses this month" : "No expenses yet"}
            description=""
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>What</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>For</TableHead>
                <TableHead>Spent by</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Payment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((x) => (
                <TableRow
                  key={x.id}
                  className={cn(can("expenses.edit") && "cursor-pointer")}
                  onClick={() => can("expenses.edit") && setDialog({ expense: x })}
                >
                  <TableCell className="text-sm whitespace-nowrap tabular-nums">{formatDate(x.date)}</TableCell>
                  <TableCell className="max-w-72 whitespace-normal">
                    <p className="text-sm font-medium">{x.title}</p>
                    {(x.vendor || x.note) && (
                      <p className="text-muted-foreground line-clamp-1 text-xs">{[x.vendor, x.note].filter(Boolean).join(" · ")}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{expenseCategoryLabel(x.category)}</TableCell>
                  <TableCell className="max-w-60 whitespace-normal">
                    {x.lead != null ? (
                      <Link to={`/leads/${x.lead}`} onClick={(e) => e.stopPropagation()} className="text-sm hover:underline">
                        {x.lead_name}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground text-sm">—</span>
                    )}
                    {(x.training_title || x.visit_date) && (
                      <p className="text-muted-foreground text-xs">
                        {x.training_title ?? (x.visit_date ? `Visit on ${formatDate(x.visit_date)}` : "")}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{x.spent_by_name || "—"}</TableCell>
                  <TableCell className="text-right text-sm font-medium tabular-nums">{money(x.amount)}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {x.status === "paid" ? (
                      <span className="text-xs whitespace-nowrap text-emerald-700">
                        Paid {x.paid_on ? formatDate(x.paid_on) : ""}
                        {x.account_name && <span className="text-muted-foreground"> · {x.account_name}</span>}
                      </span>
                    ) : can("expenses.edit") ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={save.isPending && save.variables?.id === x.id}
                        onClick={() => save.mutate({ id: x.id, body: { status: "paid", paid_on: todayIso() } })}
                      >
                        <CheckCircle2 /> Pay
                      </Button>
                    ) : (
                      <span className="text-xs text-amber-700">To pay</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <ListPager
          page={page}
          pageSize={pageSize}
          count={listQ.data?.count ?? 0}
          noun="expenses"
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </div>

      <ExpenseDialog open={dialog != null} onClose={() => setDialog(null)} expense={dialog?.expense} />
    </div>
  );
}
