import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useMessageBatches, useSendableChannels } from "@/hooks/use-messages";
import { formatClock, openBatchProgress } from "@/lib/messages";
import { EmailBatchSheet } from "./email-batch-sheet";
import { MessageBatchSheet } from "./message-batch-sheet";

type Skipped = { title: string; people: { id: number; name: string; reason: string }[] };

/**
 * Mounted once in the app: shows a bulk send's progress and the people a send
 * left out, when a toast's "See progress" / "See who" asks for them.
 */
export function MessageHost() {
  const [batchId, setBatchId] = useState<number | null>(null);
  const [emailBatchId, setEmailBatchId] = useState<number | null>(null);
  const [skipped, setSkipped] = useState<Skipped | null>(null);
  useEffect(() => {
    const open = (e: Event) => setBatchId((e as CustomEvent<number>).detail);
    const openEmail = (e: Event) => setEmailBatchId((e as CustomEvent<number>).detail);
    const who = (e: Event) => setSkipped((e as CustomEvent<Skipped>).detail);
    window.addEventListener("message-batch:open", open);
    window.addEventListener("email-batch:open", openEmail);
    window.addEventListener("message-batch:skipped", who);
    return () => {
      window.removeEventListener("message-batch:open", open);
      window.removeEventListener("email-batch:open", openEmail);
      window.removeEventListener("message-batch:skipped", who);
    };
  }, []);
  return (
    <>
      <MessageBatchSheet id={batchId} onClose={() => setBatchId(null)} />
      <EmailBatchSheet id={emailBatchId} onClose={() => setEmailBatchId(null)} />
      <Dialog open={skipped != null} onOpenChange={(o) => !o && setSkipped(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{skipped?.title}</DialogTitle>
            <DialogDescription>
              {skipped?.people.length === 1 ? "1 person" : `${skipped?.people.length ?? 0} people`} didn't get it.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
            {skipped?.people.map((p) => (
              <li key={`${p.id}-${p.reason}`} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 truncate font-medium">{p.name}</span>
                <span className="text-muted-foreground shrink-0 text-xs">{p.reason}</span>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}

/**
 * "Sending…" in the header while bulk SMS / WhatsApp sends run: the user's
 * own; for those who may stop anyone's send, every one, the
 * automatic payment reminders too, so they can be stopped.
 */
export function SendingChip() {
  const { user } = useAuth();
  const { can } = useRole();
  const staff = can("messages.stop_any");
  const sendable = useSendableChannels();
  const q = useMessageBatches(
    { ...(staff ? {} : { mine: true }), status: "running", page_size: 20 },
    { enabled: user != null && (staff || sendable.length > 0), poll: 30_000 },
  );
  const running = q.data?.results ?? [];
  if (running.length === 0) return null;
  const left = running.reduce((n, b) => n + b.counts.queued + b.counts.sending, 0);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 rounded-full" aria-label={`Sending: ${left} left`}>
          <Loader2 className="animate-spin" /> Sending… <span className="tabular-nums">{left} left</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-2">
        <ul className="space-y-1">
          {running.map((b) => {
            const done = b.counts.sent + b.counts.failed + b.counts.cancelled;
            return (
              <li key={b.id}>
                <button
                  type="button"
                  className="hover:bg-accent w-full rounded-md px-2 py-1.5 text-left text-sm"
                  onClick={() => openBatchProgress(b.id)}
                >
                  <span className="font-medium">{b.channel_display}</span>{" "}
                  <span className="tabular-nums">
                    {done}/{b.counts.total}
                  </span>
                  {(staff || b.created_by == null) && (
                    <span className="text-muted-foreground text-xs">
                      {" "}
                      ·{" "}
                      {b.source === "reminder" || b.created_by == null
                        ? "Payment reminder"
                        : (b.created_by_name ?? "someone")}
                    </span>
                  )}
                  <span className="text-muted-foreground block truncate text-xs">
                    {b.seconds_left > 0 ? `About ${formatClock(b.seconds_left)} left · ` : ""}
                    {b.text}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="mt-1 border-t pt-1">
          <Link to="/sends" className="hover:bg-accent block rounded-md px-2 py-1.5 text-sm font-medium">
            All sends
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
