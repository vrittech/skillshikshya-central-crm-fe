import { useState } from "react";
import { Chip } from "@/components/chips";
import { Input } from "@/components/ui/input";
import { followUpIso, formatDue } from "@/lib/leads-format";
import { dayFromNow, minutesFromNow, tomorrowLabel } from "@/lib/quick-times";

export type When = { date: string; time: string };

// The day chips skip Saturday, the office's day off: it moves to Sunday.
const CHIPS: { key: string; label: () => string; when: (time: string) => When }[] = [
  { key: "hour", label: () => "In 1 hour", when: () => minutesFromNow(60) },
  { key: "tomorrow", label: tomorrowLabel, when: (time) => ({ date: dayFromNow(1), time }) },
  { key: "3days", label: () => "In 3 days", when: (time) => ({ date: dayFromNow(3), time }) },
  { key: "week", label: () => "Next week", when: (time) => ({ date: dayFromNow(7), time }) },
];

/** One-tap times, or a day and time picked by hand. `time` is kept for the day chips. */
export function WhenPicker({
  value,
  onChange,
  time,
  withHour = true,
}: {
  value: When | null;
  onChange: (when: When | null) => void;
  time: string;
  withHour?: boolean;
}) {
  const [chip, setChip] = useState<string | null>(null);
  const chips = withHour ? CHIPS : CHIPS.filter((c) => c.key !== "hour");
  const pick = (key: string, when: When | null) => {
    setChip(key === chip ? null : key);
    onChange(key === chip ? null : when);
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => (
          <Chip key={c.key} active={chip === c.key} onClick={() => pick(c.key, c.when(time))}>
            {c.label()}
          </Chip>
        ))}
        <Chip active={chip === "pick"} onClick={() => pick("pick", { date: dayFromNow(1), time })}>
          Pick a day
        </Chip>
      </div>
      {chip === "pick" && value && (
        <div className="grid grid-cols-2 gap-2">
          <Input type="date" value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value })} />
          <Input type="time" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })} />
        </div>
      )}
      {chip && chip !== "pick" && value && (
        <p className="text-muted-foreground text-xs">{formatDue(followUpIso(value.date, value.time))}</p>
      )}
    </div>
  );
}

