import { useState } from "react";
import { Coins } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAddCallMinutes } from "@/hooks/use-call-minutes";
import { useUsers } from "@/hooks/use-users";
import { minutesText } from "@/lib/call-minutes";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

const QUICK_MINUTES = [30, 60, 100, 300, 500];

/** Who gets the minutes, with the balance they have now (seconds). */
export interface MinutesTarget {
  id: number;
  name: string;
  email: string;
  balanceSeconds: number;
}

/**
 * Admin: add call minutes to one user. With no `user`, the dialog starts with
 * a user search.
 */
export function AddMinutesDialog({
  user,
  open,
  onOpenChange,
}: {
  user: MinutesTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [picked, setPicked] = useState<MinutesTarget | null>(null);
  const [search, setSearch] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const add = useAddCallMinutes();

  const needsPick = user == null;
  const debounced = useDebouncedValue(search, 300);
  const usersQ = useUsers(1, 20, needsPick && open ? debounced : "", true);
  const people = usersQ.data?.results ?? [];

  const target = user ?? picked;
  const minutes = Number.parseInt(amount, 10);
  const valid = target != null && Number.isFinite(minutes) && minutes > 0 && String(minutes) === amount.trim();

  function close(next: boolean) {
    if (!next) {
      setPicked(null);
      setSearch("");
      setAmount("");
      setNote("");
    }
    onOpenChange(next);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || !target) return;
    add.mutate(
      { userId: target.id, name: target.name, payload: { amount: minutes, note: note.trim() || undefined } },
      { onSuccess: () => close(false) },
    );
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Coins className="text-brand size-5" /> Add call minutes
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          {needsPick ? (
            <div className="space-y-1.5">
              <Label required>User</Label>
              <Combobox
                value={picked ? String(picked.id) : ""}
                onChange={(id) => {
                  const u = people.find((p) => String(p.id) === id);
                  setPicked(
                    u ? { id: u.id, name: u.name, email: u.email, balanceSeconds: u.call_seconds_balance ?? 0 } : null,
                  );
                }}
                onSearchChange={setSearch}
                options={people.map((u) => ({ value: String(u.id), label: `${u.name} · ${u.email}` }))}
                selectedLabel={picked ? `${picked.name} · ${picked.email}` : undefined}
                loading={usersQ.isFetching}
                placeholder="Select user"
                searchPlaceholder="Search name or email…"
                emptyText="No users found."
              />
            </div>
          ) : (
            <div className="leading-tight">
              <p className="font-semibold">{user.name}</p>
              <p className="text-muted-foreground text-sm">{user.email}</p>
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border px-4 py-3">
            <span className="text-muted-foreground text-sm">Current balance</span>
            <span className="font-semibold tabular-nums">{target ? minutesText(target.balanceSeconds) : "—"}</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-minutes" required>
              Minutes
            </Label>
            <Input
              id="add-minutes"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="100"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus={!needsPick}
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAmount(String(m))}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition-colors",
                    amount === String(m)
                      ? "border-brand bg-brand/10 text-brand"
                      : "hover:bg-muted text-neutral-600",
                  )}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-minutes-note">Note</Label>
            <Input
              id="add-minutes-note"
              placeholder="December quota"
              maxLength={255}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {valid && target && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">New balance</span>
              <span className="font-semibold tabular-nums">{minutesText(target.balanceSeconds + minutes * 60)}</span>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={add.isPending} disabled={!valid || add.isPending}>
              Add minutes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
