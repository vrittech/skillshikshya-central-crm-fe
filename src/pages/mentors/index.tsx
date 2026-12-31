import axios from "axios";
import { CheckCircle2, PencilLine, Plus, Power, Search, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Chip } from "@/components/chips";
import { ListPager } from "@/components/list-pager";
import { EmptyState } from "@/components/states/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import {
  useDeleteMentor,
  useMentorCostSummary,
  useMentorCosts,
  useMentors,
  useSaveMentor,
  useSaveMentorCost,
} from "@/hooks/use-b2b-work";
import { hoursText, IN_HOUSE_HOURLY_RATE, money, todayIso } from "@/lib/b2b";
import { formatDate, formatPhone } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { useTeam } from "@/hooks/use-team";
import { TrainingSheet } from "@/pages/trainings/training-sheet";
import type { ApiMentor, MentorCostStatus, MentorInput } from "@/types/b2b";
import { BatchMentorPayments } from "./batch-payments";

type Tab = "payments" | "people";

/**
 * Mentors. B2B: what we owe and paid them per training, and the list of mentors.
 * Every other workspace: the mentors, and what their course batches pay them
 * month by month (external) or count (internal).
 */
export default function MentorsPage() {
  const { can } = useRole();
  const { isB2B } = useWorkspace();
  const tabs = (
    isB2B
      ? ([
          ["payments", "Payments", can("trainings.view")],
          ["people", "Mentors", can("mentors.view")],
        ] as const)
      : ([
          ["people", "Mentors", can("mentors.view")],
          ["payments", "Payments", can("mentor_payments.view")],
        ] as const)
  ).filter(([, , ok]) => ok);
  const [picked, setTab] = useState<Tab | null>(null);
  // The first tab the user may see, until they pick one (the workspace can change under us).
  const tab: Tab | undefined = tabs.find(([key]) => key === picked)?.[0] ?? tabs[0]?.[0];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Mentors</h1>
      <div className="bg-muted flex w-fit rounded-full p-0.5" role="tablist">
        {tabs.map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                "cursor-pointer rounded-full px-4 py-1.5 text-sm font-medium",
                tab === key ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
      </div>
      {tab === "payments" ? isB2B ? <Payments /> : <BatchMentorPayments /> : tab === "people" ? <People /> : null}
    </div>
  );
}

/* --------------------------------------------------------------- payments */

function Payments() {
  const { can } = useRole();
  const [status, setStatus] = useState<MentorCostStatus | null>("to_pay");
  const [mentor, setMentor] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [open, setOpen] = useState<number | null>(null);
  const mentorsQ = useMentors();
  const save = useSaveMentorCost();
  useEffect(() => setPage(1), [status, mentor, pageSize]);

  const filters = { mentor: mentor || undefined };
  const totalsQ = useMentorCostSummary(filters);
  const listQ = useMentorCosts({ ...filters, status: status ?? undefined, page, page_size: pageSize });
  const rows = listQ.data?.results ?? [];
  const t = totalsQ.data;

  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["To pay", t?.to_pay],
            ["Paid", t?.paid],
            ["In-house", t?.in_house_estimate],
            ["Total cost", t?.cost],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="bg-card rounded-lg border p-4">
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className={cn("text-lg font-semibold tabular-nums", label === "To pay" && Number(value) > 0 && "text-amber-700")}>
              {t ? money(value) : <Skeleton className="h-6 w-24" />}
            </dd>
          </div>
        ))}
      </dl>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          {(
            [
              ["to_pay", "To pay"],
              ["paid", "Paid"],
              [null, "All"],
            ] as const
          ).map(([value, label]) => (
            <Chip key={label} active={status === value} onClick={() => setStatus(value)}>
              {label}
            </Chip>
          ))}
          <div className="ml-auto w-64">
            <Combobox
              value={mentor}
              onChange={setMentor}
              options={(mentorsQ.data?.results ?? []).map((m) => ({ value: String(m.id), label: m.name }))}
              placeholder="Every mentor"
              searchPlaceholder="Search mentors…"
              emptyText="No mentor found."
            />
          </div>
        </div>
        {listQ.isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState title={status === "to_pay" ? "Nothing to pay" : "No mentor payments"} description="" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mentor</TableHead>
                <TableHead>Training</TableHead>
                <TableHead>Hours</TableHead>
                <TableHead className="text-right">Fee</TableHead>
                <TableHead className="text-right">Fuel</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Payment</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => setOpen(c.training)}>
                  <TableCell>
                    <p className="font-medium">{c.mentor_name}</p>
                    {c.in_house && <p className="text-muted-foreground text-xs">In-house</p>}
                  </TableCell>
                  <TableCell className="max-w-64 whitespace-normal">
                    <p className="text-sm">{[c.training_title, c.topic !== c.training_title && c.topic].filter(Boolean).join(" · ")}</p>
                    <Link to={`/leads/${c.lead}`} onClick={(e) => e.stopPropagation()} className="text-muted-foreground text-xs hover:underline">
                      {c.lead_name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-sm">{hoursText(c.hours) || "—"}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{c.amount != null ? money(c.amount) : "—"}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{Number(c.fuel) ? money(c.fuel) : "—"}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{money(c.cost)}</TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    {Number(c.payable) === 0 ? (
                      <span className="text-muted-foreground text-xs">Nothing to pay</span>
                    ) : c.status === "paid" ? (
                      <span className="text-xs text-emerald-700">Paid {c.paid_on ? formatDate(c.paid_on) : ""}</span>
                    ) : can("trainings.edit") ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={save.isPending && save.variables?.id === c.id}
                        onClick={() => save.mutate({ id: c.id, body: { status: "paid", paid_on: todayIso() } })}
                      >
                        <CheckCircle2 /> Pay {money(c.payable)}
                      </Button>
                    ) : (
                      <span className="text-xs text-amber-700">To pay {money(c.payable)}</span>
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
          noun="payments"
          onPage={setPage}
          onPageSize={setPageSize}
        />
      </div>
      <TrainingSheet trainingId={open} onClose={() => setOpen(null)} />
    </>
  );
}

/* ----------------------------------------------------------------- people */

/** Their course batch payments, for the list. */
function batchCells(m: ApiMentor) {
  return {
    paid: Number(m.batch_paid_total ?? 0),
    toPay: Number(m.batch_to_pay_total ?? 0),
    counted: Number(m.batch_counted_total ?? 0),
  };
}

/** The mentor as a save body, e.g. to switch them off. */
function inputOf(m: ApiMentor): MentorInput {
  return {
    name: m.name,
    phone: m.phone,
    email: m.email,
    courses: m.courses,
    in_house: m.in_house,
    user: m.user,
    hourly_rate: m.hourly_rate,
    rate_per_session: m.rate_per_session ?? null,
    notes: m.notes,
    is_active: m.is_active,
  };
}

function People() {
  const { can } = useRole();
  const { isB2B } = useWorkspace();
  const save = useSaveMentor();
  const [switchOff, setSwitchOff] = useState<{ mentor: ApiMentor; why: string } | null>(null);
  const [searchText, setSearchText] = useState("");
  const search = useDebouncedValue(searchText.trim(), 300);
  const [showOff, setShowOff] = useState(false);
  const q = useMentors({ search: search || undefined, is_active: showOff ? undefined : true });
  const remove = useDeleteMentor();
  const [dialog, setDialog] = useState<{ mentor: ApiMentor | null } | null>(null);
  const [deleting, setDeleting] = useState<ApiMentor | null>(null);
  const rows = q.data?.results ?? [];

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center gap-2 border-b p-4">
        <div className="relative min-w-56 flex-1">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search name, phone, email or what they teach"
            className="pl-9"
          />
        </div>
        <Chip active={showOff} onClick={() => setShowOff((v) => !v)}>
          Show switched off
        </Chip>
        {can("mentors.add") && (
          <Button variant="brand" onClick={() => setDialog({ mentor: null })}>
            <Plus /> Add mentor
          </Button>
        )}
      </div>
      {q.isLoading ? (
        <div className="space-y-2 p-4">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState title={search ? "No mentors match" : "No mentors yet"} description="" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mentor</TableHead>
              {!isB2B && <TableHead>Kind</TableHead>}
              <TableHead>Teaches</TableHead>
              {isB2B ? (
                <>
                  <TableHead>Phone</TableHead>
                  <TableHead>Email</TableHead>
                </>
              ) : (
                <>
                  <TableHead className="text-right">Rate per session</TableHead>
                  <TableHead className="text-right">Payments</TableHead>
                </>
              )}
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">{isB2B ? "To pay" : "To pay / Counted"}</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((m) => {
              const b = batchCells(m);
              const hasPayments = m.costs_count + (m.batch_payments_count ?? 0) > 0;
              return (
                <TableRow key={m.id} className={cn(!m.is_active && "opacity-60")}>
                  <TableCell>
                    <p className="font-medium">{m.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {[
                        isB2B && m.in_house && `In-house · ${money(Number(m.hourly_rate ?? 0) || IN_HOUSE_HOURLY_RATE)}/h`,
                        isB2B && !m.in_house && m.hourly_rate && `${money(m.hourly_rate)}/h`,
                        !isB2B && m.phone && formatPhone(m.phone),
                        !m.is_active && "Switched off",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </TableCell>
                  {!isB2B && (
                    <TableCell>
                      <Badge variant={m.in_house ? "secondary" : "outline"}>{m.in_house ? "Internal" : "External"}</Badge>
                    </TableCell>
                  )}
                  <TableCell className="max-w-56 text-sm whitespace-normal">{m.courses || "—"}</TableCell>
                  {isB2B ? (
                    <>
                      <TableCell className="text-sm">{m.phone ? formatPhone(m.phone) : "—"}</TableCell>
                      <TableCell className="text-sm">{m.email || "—"}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{Number(m.paid_total) ? money(m.paid_total) : "—"}</TableCell>
                      <TableCell className={cn("text-right text-sm tabular-nums", Number(m.to_pay_total) > 0 && "text-amber-700")}>
                        {Number(m.to_pay_total) ? money(m.to_pay_total) : "—"}
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="text-right text-sm tabular-nums">
                        {m.rate_per_session != null && m.rate_per_session !== "" ? (
                          money(m.rate_per_session)
                        ) : m.in_house ? (
                          <span className="text-muted-foreground text-xs">External average</span>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{m.batch_payments_count || "—"}</TableCell>
                      <TableCell className="text-right text-sm tabular-nums">{b.paid ? money(b.paid) : "—"}</TableCell>
                      {m.in_house ? (
                        <TableCell className="text-right text-sm tabular-nums">
                          {b.counted ? (
                            <>
                              {money(b.counted)} <span className="text-muted-foreground text-xs">counted</span>
                            </>
                          ) : (
                            "—"
                          )}
                        </TableCell>
                      ) : (
                        <TableCell className={cn("text-right text-sm tabular-nums", b.toPay > 0 && "text-amber-700")}>
                          {b.toPay ? money(b.toPay) : "—"}
                        </TableCell>
                      )}
                    </>
                  )}
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {can("mentors.edit") && (
                        <Button size="icon" variant="ghost" className="size-8" aria-label="Edit" onClick={() => setDialog({ mentor: m })}>
                          <PencilLine />
                        </Button>
                      )}
                      {can("mentors.delete") && !hasPayments && (
                        <Button size="icon" variant="ghost" className="size-8" aria-label="Delete" onClick={() => setDeleting(m)}>
                          <Trash2 className="text-destructive" />
                        </Button>
                      )}
                      {can("mentors.edit") && hasPayments && m.is_active && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-8"
                          aria-label="Switch off"
                          title="Has payments, so it can't be deleted. Switch it off instead."
                          onClick={() => setSwitchOff({ mentor: m, why: "" })}
                        >
                          <Power className="text-muted-foreground" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      <MentorDialog open={dialog != null} mentor={dialog?.mentor ?? null} onClose={() => setDialog(null)} />
      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                const m = deleting;
                if (m) {
                  remove.mutate(m.id, {
                    // "This mentor has 2 payments. Switch them off instead." The hook toasts it too.
                    onError: (e) => {
                      if (axios.isAxiosError(e) && e.response?.status === 400 && can("mentors.edit") && m.is_active) {
                        const detail = (e.response.data as { detail?: string } | undefined)?.detail ?? "";
                        setSwitchOff({ mentor: m, why: detail });
                      }
                    },
                  });
                }
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={switchOff != null} onOpenChange={(o) => !o && setSwitchOff(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch off {switchOff?.mentor.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {switchOff?.why || "They have payments, so they can't be deleted."} Their payments stay; they just
              can't be picked for new ones. You can switch them on again from Edit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (switchOff) save.mutate({ id: switchOff.mentor.id, body: { ...inputOf(switchOff.mentor), is_active: false } });
                setSwitchOff(null);
              }}
            >
              Switch off
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const EMPTY: MentorInput = {
  name: "",
  phone: "",
  email: "",
  courses: "",
  in_house: false,
  user: null,
  hourly_rate: null,
  rate_per_session: null,
  notes: "",
  is_active: true,
};

/** "1386.00" → "1386" for the input. */
const rateText = (v: string | null | undefined) => (v != null && v !== "" ? String(Number(v)) : null);

function MentorDialog({ open, mentor, onClose }: { open: boolean; mentor: ApiMentor | null; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        {open && <MentorForm mentor={mentor} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function MentorForm({ mentor, onClose }: { mentor: ApiMentor | null; onClose: () => void }) {
  const { isB2B } = useWorkspace();
  const save = useSaveMentor();
  const team = useTeam();
  const [form, setForm] = useState<MentorInput>(() =>
    mentor
      ? {
          name: mentor.name,
          phone: mentor.phone,
          email: mentor.email,
          courses: mentor.courses,
          in_house: mentor.in_house,
          user: mentor.user,
          hourly_rate: rateText(mentor.hourly_rate),
          rate_per_session: rateText(mentor.rate_per_session),
          notes: mentor.notes,
          is_active: mentor.is_active,
        }
      : EMPTY,
  );
  const [error, setError] = useState("");
  const [rateError, setRateError] = useState("");
  const set = <K extends keyof MentorInput>(key: K, v: MentorInput[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setError("");
  };

  function submit() {
    if (!form.name.trim()) {
      setError("Enter the name.");
      return;
    }
    const rate = form.rate_per_session?.trim() ?? "";
    if (rate && !/^\d+(\.\d{1,2})?$/.test(rate)) {
      setRateError("Enter an amount of 0 or more.");
      return;
    }
    save.mutate(
      {
        id: mentor?.id,
        body: {
          ...form,
          name: form.name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          courses: form.courses.trim(),
          notes: form.notes.trim(),
          hourly_rate: form.hourly_rate?.trim() || null,
          rate_per_session: rate || null,
          user: form.in_house ? form.user : null,
        },
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          const data = axios.isAxiosError(e) ? (e.response?.data as Record<string, unknown> | undefined) : undefined;
          const r = data?.rate_per_session;
          if (r) setRateError(Array.isArray(r) ? String(r[0]) : String(r));
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{mentor ? "Edit mentor" : "Add mentor"}</DialogTitle>
      </DialogHeader>
      <form
        id="mentor-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="mentor-name" required>
            Name
          </Label>
          <Input id="mentor-name" value={form.name} aria-invalid={!!error} onChange={(e) => set("name", e.target.value)} autoFocus />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="mentor-courses">Teaches</Label>
          <Input
            id="mentor-courses"
            value={form.courses}
            onChange={(e) => set("courses", e.target.value)}
            placeholder="UI/UX, Digital Marketing"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="mentor-phone">Phone</Label>
          <Input id="mentor-phone" inputMode="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="mentor-email">Email</Label>
          <Input id="mentor-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="mentor-kind">Kind</Label>
          <Select value={form.in_house ? "internal" : "external"} onValueChange={(v) => set("in_house", v === "internal")}>
            <SelectTrigger id="mentor-kind">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="external">External</SelectItem>
              <SelectItem value="internal">Internal (team member)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid content-start gap-2">
          <Label htmlFor="mentor-session-rate">Rate per session (Rs)</Label>
          <Input
            id="mentor-session-rate"
            inputMode="decimal"
            value={form.rate_per_session ?? ""}
            aria-invalid={!!rateError}
            onChange={(e) => {
              set("rate_per_session", e.target.value.replace(/[^\d.]/g, ""));
              setRateError("");
            }}
          />
          {rateError ? (
            <p className="text-destructive text-xs">{rateError}</p>
          ) : (
            <p className="text-muted-foreground text-xs">
              {form.in_house ? "Leave blank to use the external mentors' average." : "What a session is paid."}
            </p>
          )}
        </div>
        {isB2B && (
          <div className="grid gap-2">
            <Label htmlFor="mentor-rate">Per hour (trainings)</Label>
            <Input
              id="mentor-rate"
              inputMode="decimal"
              value={form.hourly_rate ?? ""}
              onChange={(e) => set("hourly_rate", e.target.value.replace(/[^\d.]/g, ""))}
              placeholder={form.in_house ? String(IN_HOUSE_HOURLY_RATE) : ""}
            />
          </div>
        )}
        {form.in_house && team.length > 0 && (
          <div className="grid gap-2 sm:col-span-2">
            <Label>Team member</Label>
            <Combobox
              value={form.user != null ? String(form.user) : ""}
              onChange={(v) => set("user", v ? Number(v) : null)}
              options={team.map((p) => ({ value: String(p.id), label: p.name }))}
              placeholder="No one"
              searchPlaceholder="Search people…"
              emptyText="No one found."
              selectedLabel={mentor?.user_name ?? undefined}
            />
          </div>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="mentor-notes">Notes</Label>
          <Textarea id="mentor-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
        {mentor && (
          <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={form.is_active} onCheckedChange={(on) => set("is_active", on === true)} />
            Active
          </label>
        )}
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="mentor-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {mentor ? "Save" : "Add"}
        </Button>
      </DialogFooter>
    </>
  );
}
