import { cn } from "@/lib/utils";

/** Pick one of a few values, as a row of joined buttons (a radio group). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
  className,
}: {
  options: { value: T; label: React.ReactNode; disabled?: boolean; title?: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Read out to screen readers. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("bg-muted inline-flex rounded-full p-0.5", className)} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const off = disabled || o.disabled;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={off}
            title={o.title}
            onClick={() => value !== o.value && onChange(o.value)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap enabled:cursor-pointer disabled:opacity-50",
              value === o.value ? "bg-card shadow-sm" : "text-muted-foreground enabled:hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
