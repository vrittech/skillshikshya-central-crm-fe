import { ArrowDown, ArrowUp } from "lucide-react";
import { TableHead } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** A table heading that sorts by its column; an arrow shows the sorted column's order. */
export function SortHead<K extends string>({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: K;
  sort: { key: K; desc: boolean };
  onSort: (k: K) => void;
  className?: string;
}) {
  const active = sort.key === k;
  const Icon = sort.desc ? ArrowDown : ArrowUp;
  return (
    <TableHead className={className} aria-sort={active ? (sort.desc ? "descending" : "ascending") : undefined}>
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap hover:underline",
          active && "text-foreground",
        )}
      >
        {label}
        {active && <Icon className="size-3" />}
      </button>
    </TableHead>
  );
}
