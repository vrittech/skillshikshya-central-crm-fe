import { cn } from "@/lib/utils";

/** A one-tap choice. `active` shows it as picked. */
export function Chip({
  active = false,
  onClick,
  children,
  className,
  disabled,
  title,
}: {
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        "inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-3.5",
        active
          ? "border-brand-container bg-brand-fixed-dim/20 text-brand-container"
          : "text-muted-foreground hover:text-foreground hover:border-foreground/30",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Pick one of a few values; tapping the picked one again clears it when `clearable`. */
export function ChipPicker<T extends string>({
  options,
  value,
  onChange,
  clearable = false,
  className,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T | "" | null | undefined;
  onChange: (value: T | "") => void;
  clearable?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((o) => (
        <Chip
          key={o.value}
          active={value === o.value}
          onClick={() => onChange(clearable && value === o.value ? "" : o.value)}
        >
          {o.label}
        </Chip>
      ))}
    </div>
  );
}
