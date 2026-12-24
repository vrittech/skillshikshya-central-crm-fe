import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { OtjBatchStatus } from "@/types/otj";
import { STATUS_LABEL } from "./format";

const STATUS_VARIANT: Record<OtjBatchStatus, "brand" | "warning" | "secondary" | "outline"> = {
  upcoming: "warning",
  running: "brand",
  closed: "secondary",
  completed: "outline",
};

export function OtjStatusBadge({ status }: { status: OtjBatchStatus }) {
  return <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>;
}

export function Tile({
  label,
  value,
  tone,
  loading = false,
}: {
  label: string;
  value: React.ReactNode;
  tone?: "due" | "paid" | "otj";
  loading?: boolean;
}) {
  return (
    <div className="bg-card min-w-0 rounded-xl border px-4 py-3">
      <p className="text-muted-foreground truncate text-sm">{label}</p>
      {loading ? (
        <Skeleton className="mt-1 h-7 w-20" />
      ) : (
        <p
          className={cn(
            "mt-1 truncate text-xl font-semibold tabular-nums",
            tone === "due" && "text-amber-700",
            tone === "paid" && "text-emerald-700",
            tone === "otj" && "text-violet-700",
          )}
        >
          {value}
        </p>
      )}
    </div>
  );
}

/** Paid by partner, part paid or nothing paid yet. */
export function PaidBadge({ fee, paid, due }: { fee: string; paid: string; due: string }) {
  if (Number(fee) > 0 && Number(due) <= 0) return <Badge variant="brand">Paid by partner</Badge>;
  if (Number(paid) > 0) return <Badge variant="warning">Part paid</Badge>;
  if (Number(fee) <= 0) return <Badge variant="secondary">No fee</Badge>;
  return <Badge variant="outline">Not paid</Badge>;
}

export function FieldError({ children }: { children?: string | null }) {
  if (!children) return null;
  return <p className="text-destructive text-xs">{children}</p>;
}

/** A message from the server, shown in a dialog as it is. */
export function ServerError({ children }: { children?: string | null }) {
  if (!children) return null;
  return (
    <p className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2 text-sm">
      {children}
    </p>
  );
}

export const OTJ_HEADING = "text-2xl leading-8 font-semibold tracking-[-0.48px]";
