import { useState } from "react";
import { Chip } from "@/components/chips";
import { Combobox } from "@/components/ui/combobox";
import { useOrganizations } from "@/hooks/use-b2b";
import { cn } from "@/lib/utils";

/** Pick an organization, searching by name, phone or contact person. */
export function OrganizationPicker({
  value,
  onChange,
  selectedLabel,
  disabled,
}: {
  value: number | null;
  onChange: (id: number | null, name: string) => void;
  selectedLabel?: string;
  disabled?: boolean;
}) {
  const [search, setSearch] = useState("");
  const q = useOrganizations({ search: search || undefined, page: 1, page_size: 20, ordering: "full_name" });
  const options = (q.data?.results ?? []).map((o) => ({
    value: String(o.id),
    label: [o.full_name || o.reference_number, o.sector_name].filter(Boolean).join(" · "),
  }));
  return (
    <Combobox
      value={value != null ? String(value) : ""}
      onChange={(v) => onChange(v ? Number(v) : null, options.find((o) => o.value === v)?.label ?? "")}
      options={options}
      placeholder="Pick an organization"
      searchPlaceholder="Search organizations…"
      emptyText="No organization found."
      onSearchChange={setSearch}
      loading={q.isFetching}
      selectedLabel={selectedLabel}
      disabled={disabled}
    />
  );
}

/** Tap people on or off. */
export function PeopleChips({
  people,
  value,
  onChange,
  className,
}: {
  people: { id: number; name: string }[];
  value: number[];
  onChange: (ids: number[]) => void;
  className?: string;
}) {
  if (people.length === 0) return <p className="text-muted-foreground text-sm">—</p>;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {people.map((p) => (
        <Chip
          key={p.id}
          active={value.includes(p.id)}
          onClick={() => onChange(value.includes(p.id) ? value.filter((x) => x !== p.id) : [...value, p.id])}
        >
          {p.name}
        </Chip>
      ))}
    </div>
  );
}

/** One of a few values, as chips. */
export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <Chip key={o.value} active={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </Chip>
      ))}
    </div>
  );
}
