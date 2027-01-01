import { Search, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import type { CallView } from "@/lib/call-filters";
import { DateFilter } from "./date-filter";

/** A Select can't hold "", which is "any" in the view. */
const ANY = "all";
const fromAny = (value: string) => (value === ANY ? "" : value);

export function CallFiltersBar({
  view,
  onChange,
  searchText,
  onSearchText,
  loggedByName,
  filtered,
  onClear,
}: {
  view: CallView;
  onChange: (patch: Partial<CallView>) => void;
  searchText: string;
  onSearchText: (text: string) => void;
  /** The picked user's name, for when they are not among the users loaded. */
  loggedByName?: string;
  filtered: boolean;
  onClear: () => void;
}) {
  const [userSearch, setUserSearch] = useState("");
  const usersQ = useUsers(1, 50, userSearch, true);
  const statusesQ = useLeadStatuses();

  return (
    <div className="flex flex-wrap items-center gap-2 border-b p-4">
      <div className="relative min-w-[14rem] flex-1">
        <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
        <Input
          placeholder="Search lead, phone, caller or notes"
          aria-label="Search calls"
          className="pl-9"
          value={searchText}
          onChange={(e) => onSearchText(e.target.value)}
        />
      </div>
      <DateFilter from={view.from} to={view.to} onChange={onChange} />
      <Select
        value={view.direction || ANY}
        onValueChange={(v) => onChange({ direction: fromAny(v) as CallView["direction"] })}
      >
        <SelectTrigger className="w-36" aria-label="Direction">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>All directions</SelectItem>
          <SelectItem value="outbound">Outbound</SelectItem>
          <SelectItem value="inbound">Inbound</SelectItem>
          <SelectItem value="whatsapp">WhatsApp call</SelectItem>
        </SelectContent>
      </Select>
      <Select value={view.outcome || ANY} onValueChange={(v) => onChange({ outcome: fromAny(v) })}>
        <SelectTrigger className="w-44" aria-label="Outcome">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>All outcomes</SelectItem>
          {(statusesQ.data?.results ?? []).map((status) => (
            <SelectItem key={status.id} value={status.name}>
              {status.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Combobox
        className="w-44"
        value={view.by}
        onChange={(by) => onChange({ by })}
        options={[
          { value: "", label: "Everyone" },
          ...(usersQ.data?.results ?? []).map((user) => ({ value: String(user.id), label: user.name })),
        ]}
        searchPlaceholder="Search users…"
        onSearchChange={setUserSearch}
        loading={usersQ.isFetching}
        selectedLabel={loggedByName ?? "1 user"}
      />
      {filtered && (
        <Button variant="ghost" onClick={onClear}>
          <X /> Clear filters
        </Button>
      )}
    </div>
  );
}
