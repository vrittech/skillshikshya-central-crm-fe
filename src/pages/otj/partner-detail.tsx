import { ArrowLeft, ArrowRight, PencilLine, Plus, Wallet } from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useOtjBatches, useOtjPartner, useSwitchOtjPartner } from "@/hooks/use-otj";
import { formatDate, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { OtjBatch } from "@/types/otj";
import { KIND_LABEL, npr } from "./format";
import { OtjBatchDialog } from "./otj-batch-dialog";
import { PartnerFormDialog } from "./partner-dialogs";
import { OTJ_HEADING, OtjStatusBadge, Tile } from "./parts";
import { OtjPaymentsList, RecordOtjPaymentDialog } from "./payments";

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-neutral-500">{label}</p>
      <div className="mt-1 truncate text-sm font-medium">{children}</div>
    </div>
  );
}

function dates(b: OtjBatch) {
  if (!b.start_date && !b.end_date) return "No dates set";
  return `${formatDate(b.start_date ?? undefined)} – ${b.end_date ? formatDate(b.end_date) : "open"}`;
}

function OtjBatchCard({ batch: b }: { batch: OtjBatch }) {
  const due = Number(b.totals.due);
  return (
    <Link
      to={`/otj/batches/${b.id}`}
      className="bg-card hover:border-brand/40 focus-visible:ring-ring flex flex-col gap-3 rounded-xl border p-5 transition-colors outline-none focus-visible:ring-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{b.name}</h3>
          <p className="text-muted-foreground text-sm">
            {dates(b)} · {npr(b.fee_per_student)} each
          </p>
        </div>
        <OtjStatusBadge status={b.status} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="font-semibold text-violet-700 tabular-nums">{b.totals.members}</p>
          <p className="text-muted-foreground text-xs">Students</p>
        </div>
        <div>
          <p className="font-semibold text-emerald-700 tabular-nums">{Number(b.totals.paid).toLocaleString("en-IN")}</p>
          <p className="text-muted-foreground text-xs">Paid</p>
        </div>
        <div>
          <p className={cn("font-semibold tabular-nums", due > 0 && "text-amber-700")}>{due.toLocaleString("en-IN")}</p>
          <p className="text-muted-foreground text-xs">Due</p>
        </div>
      </div>
      <div className="text-muted-foreground mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs">
        <span>
          {b.assigned_count} of {b.totals.members} have a course · {b.seated_count ?? 0} in batches
        </span>
        <ArrowRight className="size-4" />
      </div>
    </Link>
  );
}

/** One partner: who to call, its OTJ batches, what it owes and what it paid. */
export default function OtjPartnerPage() {
  const { id } = useParams();
  const { can } = useRole();
  const partnerId = id ? Number(id) : null;
  const partnerQ = useOtjPartner(partnerId);
  const batchesQ = useOtjBatches({ partner: partnerId ?? undefined }, partnerId != null);
  const partner = partnerQ.data;
  const batches = batchesQ.data?.results ?? [];
  const [editing, setEditing] = useState(false);
  const [newBatch, setNewBatch] = useState(false);
  const [paying, setPaying] = useState(false);
  const switchPartner = useSwitchOtjPartner();

  const back = (
    <Link to="/otj" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
      <ArrowLeft className="size-4" /> OTJ
    </Link>
  );

  if (partnerQ.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-60 w-full rounded-xl" />
      </div>
    );
  }
  if (!partner) {
    return (
      <div className="space-y-6">
        {back}
        <div className="flex min-h-[40dvh] items-center justify-center">
          <h1 className="text-xl font-semibold">Partner not found</h1>
        </div>
      </div>
    );
  }

  const t = partner.totals;

  return (
    <div className="space-y-6">
      {back}

      <Card className="gap-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className={OTJ_HEADING}>{partner.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Badge variant="outline">{KIND_LABEL[partner.kind]}</Badge>
              {!partner.is_active && <Badge variant="secondary">Switched off</Badge>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {can("otj.payments.add") && Number(t.due) > 0 && (
              <Button variant="outline" onClick={() => setPaying(true)}>
                <Wallet /> Record payment
              </Button>
            )}
            {can("otj.partners.edit") && (
              <>
                <Button
                  variant="outline"
                  loading={switchPartner.isPending}
                  onClick={() => switchPartner.mutate({ id: partner.id, active: !partner.is_active })}
                >
                  {partner.is_active ? "Switch off" : "Switch on"}
                </Button>
                <Button variant="outline" onClick={() => setEditing(true)}>
                  <PencilLine /> Edit partner
                </Button>
              </>
            )}
            {can("otj.batches.add") && partner.is_active && (
              <Button variant="brand" onClick={() => setNewBatch(true)}>
                <Plus /> New OTJ batch
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Fact label="Contact person">
            {partner.contact_person || "—"}
            {partner.contact_phone ? ` · ${formatPhone(partner.contact_phone)}` : ""}
          </Fact>
          <Fact label="Phone">{partner.phone ? formatPhone(partner.phone) : "—"}</Fact>
          <Fact label="Email">{partner.email || "—"}</Fact>
          <Fact label="Address">{partner.address || "—"}</Fact>
        </div>
        {partner.notes && <p className="text-muted-foreground text-sm whitespace-pre-line">{partner.notes}</p>}
      </Card>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label="OTJ batches" value={partner.batches_count} />
        <Tile label="Students" value={t.members} tone="otj" />
        <Tile label="Billed" value={npr(t.fee)} />
        <Tile label="Collected" value={npr(t.paid)} tone="paid" />
        <Tile label="Due" value={npr(t.due)} tone="due" />
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">OTJ batches</h2>
        {batchesQ.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-44 w-full rounded-xl" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        ) : batches.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed py-10 text-center text-sm">
            No OTJ batches for this partner yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => (
              <OtjBatchCard key={b.id} batch={b} />
            ))}
          </div>
        )}
      </section>

      {can("otj.payments.view") && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold">Payments</h2>
          <OtjPaymentsList params={{ partner: partner.id }} showBatch />
        </section>
      )}

      <PartnerFormDialog open={editing} onClose={() => setEditing(false)} partner={partner} />
      <OtjBatchDialog open={newBatch} onClose={() => setNewBatch(false)} batch={null} partnerId={partner.id} />
      <RecordOtjPaymentDialog
        open={paying}
        onClose={() => setPaying(false)}
        partner={{ id: partner.id, name: partner.name }}
      />
    </div>
  );
}
