import { SourceIcon } from "@/components/source-icon";
import { ORIGINS } from "@/lib/lead-origin";
import { cn } from "@/lib/utils";
import type { ApiLeadOrigin } from "@/types/leads-api";

/**
 * Where a lead came from, as a coloured pill. Social and other leads name
 * their source (Instagram, Referral...) with its icon.
 */
export function OriginBadge({
  origin,
  sourceName,
  className,
}: {
  origin?: ApiLeadOrigin | null;
  sourceName?: string | null;
  className?: string;
}) {
  if (!origin) return null;
  const style = ORIGINS[origin];
  const named = (origin === "social" || origin === "other") && sourceName;
  const Icon = style.icon;
  const label = named ? sourceName : style.label;
  return (
    <span
      title={named ? `${style.label} · ${sourceName}` : style.label}
      className={cn(
        "inline-flex h-5 max-w-full shrink-0 items-center gap-1 rounded-full border px-1.5 text-[11px] leading-none font-medium whitespace-nowrap",
        style.badge,
        className,
      )}
    >
      {named ? <SourceIcon name={sourceName} className="size-3" /> : <Icon className="size-3 shrink-0" />}
      <span className="truncate">{label}</span>
    </span>
  );
}
