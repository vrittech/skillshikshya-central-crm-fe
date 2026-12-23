import { ArrowRight, Building2, Plus, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useOtjBatches, useOtjPartners } from "@/hooks/use-otj";
import { cn } from "@/lib/utils";
import type { OtjPartner } from "@/types/otj";
import { KIND_LABEL, npr, round2 } from "./format";
import { OtjBatchDialog } from "./otj-batch-dialog";
import { PartnerFormDialog, PartnersSheet } from "./partner-dialogs";
import { OTJ_HEADING, Tile } from "./parts";

function PartnerCard({ partner: p }: { partner: OtjPartner }) {
  return (
    <Link
      to={`/otj/partners/${p.id}`}
      className={cn(
        "bg-card hover:border-brand/40 focus-visible:ring-ring flex flex-col gap-4 rounded-xl border p-5 transition-colors outline-none focus-visible:ring-2",
        !p.is_active && "opacity-60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="bg-muted text-muted-foreground inline-flex size-9 items-center justify-center rounded-lg">
          <Building2 className="size-4" />
        </span>
        <div className="flex flex-wrap justify-end gap-1">
          {!p.is_active && <Badge variant="secondary">Switched off</Badge>}
          <Badge variant="outline">{KIND_LABEL[p.kind]}</Badge>
        </div>
      </div>
      <div className="min-w-0">
        <h3 className="truncate font-semibold">{p.name}</h3>
        <p className="text-muted-foreground truncate text-sm">{p.address || "—"}</p>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="font-semibold tabular-nums">{p.batches_count}</p>
          <p className="text-muted-foreground text-xs">Batches</p>
        </div>
        <div>
          <p className="font-semibold text-violet-700 tabular-nums">{p.totals.members}</p>
          <p className="text-muted-foreground text-xs">Students</p>
        </div>
        <div>
          <p className={cn("font-semibold tabular-nums", Number(p.totals.due) > 0 && "text-amber-700")}>
            {Number(p.totals.due).toLocaleString("en-IN")}
          </p>
          <p className="text-muted-foreground text-xs">Due</p>
        </div>
      </div>
      <div className="text-muted-foreground mt-auto flex items-center justify-between gap-2 border-t pt-3 text-xs">
        <span>
          Collected <span className="font-semibold text-emerald-700">{npr(p.totals.paid)}</span> of {npr(p.totals.fee)}
        </span>
        <ArrowRight className="size-4" />
      </div>
    </Link>
  );
}

/** Partner colleges and businesses, the students they send, and what they owe. */
export default function OtjPage() {
  const { can } = useRole();
  const partnersQ = useOtjPartners();
  const batchesQ = useOtjBatches({ page_size: 1 });
  const partners = partnersQ.data?.results ?? [];
  const [manageOpen, setManageOpen] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const sum = (key: "paid" | "due") => round2(partners.reduce((t, p) => t + Number(p.totals[key]), 0));
  const students = partners.reduce((t, p) => t + p.totals.members, 0);
  const loading = partnersQ.isLoading;
  // Active partners first, then by name.
  const sorted = [...partners].sort(
    (a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className={OTJ_HEADING}>OTJ</h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            Partner colleges and businesses send students. The partner pays for them in bulk.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setManageOpen(true)}>
            <Users /> Manage partners
          </Button>
          {can("otj.batches.add") && (
            <Button variant="brand" onClick={() => setBatchOpen(true)} disabled={!loading && partners.length === 0}>
              <Plus /> New OTJ batch
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Tile label="Partners" value={partners.length} loading={loading} />
        <Tile label="OTJ batches" value={batchesQ.data?.count ?? 0} loading={batchesQ.isLoading} />
        <Tile label="OTJ students" value={students} tone="otj" loading={loading} />
        <Tile label="Collected from partners" value={npr(sum("paid"))} tone="paid" loading={loading} />
        <Tile label="Due from partners" value={npr(sum("due"))} tone="due" loading={loading} />
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-52 w-full rounded-xl" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-muted-foreground rounded-xl border border-dashed py-12 text-center text-sm">
          No partners yet.
          {can("otj.partners.add") && (
            <>
              {" "}
              <button type="button" className="text-brand font-medium hover:underline" onClick={() => setAddOpen(true)}>
                Add the first one
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.map((p) => (
            <PartnerCard key={p.id} partner={p} />
          ))}
        </div>
      )}

      <PartnersSheet open={manageOpen} onClose={() => setManageOpen(false)} />
      <PartnerFormDialog open={addOpen} onClose={() => setAddOpen(false)} partner={null} />
      <OtjBatchDialog open={batchOpen} onClose={() => setBatchOpen(false)} batch={null} />
    </div>
  );
}
