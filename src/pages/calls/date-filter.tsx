import { useState } from "react";
import { DateRange } from "@/components/date-range";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { presetDays, type DatePreset } from "@/lib/call-filters";
import { nepalToday } from "@/lib/leads-format";

type Choice = "any" | DatePreset | "custom";

const CHOICES: { value: Choice; label: string }[] = [
  { value: "any", label: "Any time" },
  { value: "today", label: "Today" },
  { value: "last7", label: "Last 7 days" },
  { value: "month", label: "This month" },
  { value: "custom", label: "Custom" },
];

/** Date range by preset, or from → to with Custom. Values are "YYYY-MM-DD" or "" for no limit. */
export function DateFilter({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (days: { from: string; to: string }) => void;
}) {
  const [picked, setPicked] = useState<Choice>("any");
  const presets = presetDays(nepalToday());
  const choice = choiceFor(from, to, picked, presets);

  function pick(next: Choice) {
    setPicked(next);
    if (next === "any") onChange({ from: "", to: "" });
    // Custom starts from the days already chosen, else from today.
    else if (next === "custom") onChange(from || to ? { from, to } : presets.today);
    else onChange(presets[next]);
  }

  return (
    <>
      <Select value={choice} onValueChange={(v) => pick(v as Choice)}>
        <SelectTrigger className="w-36" aria-label="Dates">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {CHOICES.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {choice === "custom" && (
        <DateRange
          className="flex-wrap"
          from={from}
          to={to}
          onFromChange={(day) => onChange({ from: day, to })}
          onToChange={(day) => onChange({ from, to: day })}
        />
      )}
    </>
  );
}

/**
 * The choice to show for the days in the URL. Two presets can cover the same
 * days (on the 1st, Today and This month), so the one picked here wins.
 */
function choiceFor(from: string, to: string, picked: Choice, presets: ReturnType<typeof presetDays>): Choice {
  if (!from && !to) return "any";
  const matching = (Object.keys(presets) as DatePreset[]).filter(
    (p) => presets[p].from === from && presets[p].to === to,
  );
  if (picked === "custom" || matching.length === 0) return "custom";
  return matching.find((p) => p === picked) ?? matching[0];
}
