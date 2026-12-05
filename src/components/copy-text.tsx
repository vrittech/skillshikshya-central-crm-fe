import { Copy } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

/** Text with a copy icon; a tap copies the text. `display` shows it another way (a formatted phone). */
export function CopyText({
  text,
  label,
  display,
  className,
}: {
  text: string;
  label: string;
  display?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      title={`Copy ${label.toLowerCase()}`}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(text).then(
          () => toast.success(`${label} copied`),
          () => toast.error("Could not copy"),
        );
      }}
      className={cn("hover:text-foreground inline-flex min-w-0 cursor-pointer items-center gap-1", className)}
    >
      <span className="truncate">{display ?? text}</span>
      <Copy className="size-3.5 shrink-0 opacity-60" />
    </button>
  );
}
