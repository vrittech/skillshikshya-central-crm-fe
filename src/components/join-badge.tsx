import { Repeat } from "lucide-react";
import { JOIN_LABEL, JOIN_TONE } from "@/lib/join-type";
import { cn } from "@/lib/utils";
import type { JoinType } from "@/types";

const PILL =
  "inline-flex h-5 shrink-0 items-center gap-1 rounded-full border px-1.5 text-[11px] leading-none font-medium whitespace-nowrap";

/** JRP or OTJ as a pill. Normal shows nothing unless `showNormal`. */
export function JoinBadge({
  joinType,
  showNormal = false,
  className,
}: {
  joinType?: JoinType | null;
  showNormal?: boolean;
  className?: string;
}) {
  if (!joinType || (joinType === "normal" && !showNormal)) return null;
  return <span className={cn(PILL, JOIN_TONE[joinType], className)}>{JOIN_LABEL[joinType]}</span>;
}

/** A repeat seat: the same course again, with no fee of its own. */
export function RepeatBadge({ className }: { className?: string }) {
  return (
    <span className={cn(PILL, "border-sky-200 bg-sky-50 text-sky-700", className)}>
      <Repeat className="size-3" /> Repeat
    </span>
  );
}
