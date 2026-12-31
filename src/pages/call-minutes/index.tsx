import { Coins, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRole } from "@/context/role";
import { useCallBalances, useCallMinutesHistory, useMyCallMinutes } from "@/hooks/use-call-minutes";
import { useUsers } from "@/hooks/use-users";
import { minutesText, signedMinutesText } from "@/lib/call-minutes";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { AddMinutesDialog, type MinutesTarget } from "@/pages/users/call-minutes-dialog";
import type { CallMinutesTransaction, CallMinutesTransactionType } from "@/types/call-minutes";

const TYPE_LABELS: Record<CallMinutesTransactionType, string> = {
  topup: "Added",
  deduction: "Call",
  adjustment: "Adjustment",
};

function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function CallMinutesPage() {
  const { can } = useRole();
  // Topping up and seeing everyone's balances and history are separate rights.
  const canTopUp = can("minutes.top_up");
  const seesAll = can("minutes.view_all");
  const [adding, setAdding] = useState<MinutesTarget | null | undefined>(undefined);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Call minutes</h1>
        {canTopUp && (
          <Button variant="brand" onClick={() => setAdding(null)}>
            <Coins /> Add minutes
          </Button>
        )}
      </div>

      {seesAll ? <Balances onAdd={canTopUp ? setAdding : undefined} /> : <MyBalance />}
      <History seesAll={seesAll} />

      <AddMinutesDialog
        user={adding ?? null}
        open={adding !== undefined}
        onOpenChange={(o) => !o && setAdding(undefined)}
      />
    </div>
  );
}

function MyBalance() {
  const { data, isLoading } = useMyCallMinutes();
  return (
    <Card className="max-w-sm gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">Balance</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-9 w-32" />
        ) : (
          <p className="text-3xl font-semibold tabular-nums">{minutesText(data?.balance_seconds)}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Every active user's balance, with an Add button per person for those who may top up. */
function Balances({ onAdd }: { onAdd?: (target: MinutesTarget) => void }) {
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => setPage(1), [debounced]);
  const { data, isLoading } = useCallBalances(page, pageSize, debounced);
  const rows = data?.results ?? [];

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
        <h2 className="font-semibold">Balances</h2>
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input placeholder="Search users…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">User</TableHead>
              <TableHead>Balance</TableHead>
              <TableHead>Last added</TableHead>
              <TableHead className="pr-6 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={4} className="pl-6">
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground py-10 text-center">
                  No users.
                </TableCell>
              </TableRow>
            )}
            {rows.map((u) => {
              const last = u.recent_topups[0];
              return (
                <TableRow key={u.id}>
                  <TableCell className="pl-6">
                    <p className="font-semibold">{u.name}</p>
                    <p className="text-muted-foreground text-xs">{u.email}</p>
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">{minutesText(u.call_seconds_balance)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {last ? (
                      <>
                        <span className="tabular-nums">{minutesText(last.amount)}</span>
                        <span className="text-xs"> · {when(last.created_at)}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="pr-6 text-right">
                    {onAdd && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          onAdd({ id: u.id, name: u.name, email: u.email, balanceSeconds: u.call_seconds_balance })
                        }
                      >
                        <Plus /> Add
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <ListPager
        page={page}
        pageSize={pageSize}
        count={data?.count ?? 0}
        noun="users"
        onPage={setPage}
        onPageSize={(n) => {
          setPageSize(n);
          setPage(1);
        }}
      />
    </div>
  );
}

/** Minutes added and used. With the right to see everyone's, one person can be picked (?user=). */
function History({ seesAll }: { seesAll: boolean }) {
  const [params, setParams] = useSearchParams();
  const userFilter = seesAll ? params.get("user") ?? "all" : "all";
  const [type, setType] = useState<"all" | CallMinutesTransactionType>("all");
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 300);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => setPage(1), [debounced, type, userFilter]);

  const users = useUsers(1, 100, "", true);
  const { data, isLoading } = useCallMinutesHistory({
    page,
    page_size: pageSize,
    type: type === "all" ? undefined : type,
    user: userFilter === "all" ? undefined : Number(userFilter),
    search: debounced || undefined,
  });
  const rows = data?.results ?? [];
  const cols = seesAll ? 6 : 5;

  function pickUser(v: string) {
    const next = new URLSearchParams(params);
    if (v === "all") next.delete("user");
    else next.set("user", v);
    setParams(next, { replace: true });
  }

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <h2 className="mr-auto font-semibold">History</h2>
        {seesAll && (
          <>
            <div className="relative w-full sm:w-52">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input placeholder="Search…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={userFilter} onValueChange={pickUser}>
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Everyone</SelectItem>
                {users.data?.results.map((u) => (
                  <SelectItem key={u.id} value={String(u.id)}>
                    {u.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
        <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="topup">Added</SelectItem>
            <SelectItem value="deduction">Calls</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">When</TableHead>
              {seesAll && <TableHead>User</TableHead>}
              <TableHead>Type</TableHead>
              <TableHead>Minutes</TableHead>
              <TableHead>Balance after</TableHead>
              <TableHead className="pr-6">Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={cols} className="pl-6">
                    <Skeleton className="h-5 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={cols} className="text-muted-foreground py-10 text-center">
                  No history.
                </TableCell>
              </TableRow>
            )}
            {rows.map((t) => (
              <HistoryRow key={t.id} row={t} seesAll={seesAll} />
            ))}
          </TableBody>
        </Table>
      </div>
      <ListPager
        page={page}
        pageSize={pageSize}
        count={data?.count ?? 0}
        noun="history"
        onPage={setPage}
        onPageSize={(n) => {
          setPageSize(n);
          setPage(1);
        }}
      />
    </div>
  );
}

function HistoryRow({ row: t, seesAll }: { row: CallMinutesTransaction; seesAll: boolean }) {
  return (
    <TableRow>
      <TableCell className="text-muted-foreground pl-6 whitespace-nowrap">{when(t.created_at)}</TableCell>
      {seesAll && (
        <TableCell>
          <p className="font-medium">{t.user_name}</p>
          <p className="text-muted-foreground text-xs">{t.user_email}</p>
        </TableCell>
      )}
      <TableCell>
        <Badge variant={t.amount >= 0 ? "brand" : "secondary"}>{TYPE_LABELS[t.type]}</Badge>
      </TableCell>
      <TableCell
        className={
          t.amount >= 0
            ? "font-semibold whitespace-nowrap text-emerald-600 tabular-nums"
            : "text-destructive font-semibold whitespace-nowrap tabular-nums"
        }
      >
        {signedMinutesText(t.amount)}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">{minutesText(t.balance_after)}</TableCell>
      <TableCell className="text-muted-foreground max-w-72 pr-6">
        {t.type === "deduction" ? (
          t.lead_id ? (
            <Link to={`/leads/${t.lead_id}`} className="text-foreground hover:text-brand font-medium">
              {t.lead_name || `Lead #${t.lead_id}`}
            </Link>
          ) : (
            "—"
          )
        ) : (
          <span className="line-clamp-2">
            {[t.note, t.created_by_name && `by ${t.created_by_name}`].filter(Boolean).join(" · ") || "—"}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
