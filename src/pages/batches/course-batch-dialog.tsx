import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/auth";
import {
  useBatches,
  useCreateCourseBatch,
  useUpdateCourseBatch,
} from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useLearningModes } from "@/hooks/use-lead-config";
import type {
  CourseBatch,
  CourseBatchPayload,
  CourseBatchStatus,
} from "@/types";
import { slotTimes } from "@/lib/time-slots";
import { BatchDialog } from "./batch-dialog";

interface FormState {
  name: string;
  batch_number: string;
  course: string;
  /** Shift (time slot) ids, in the order picked. The first is the batch's main shift. */
  shifts: string[];
  start_date: string;
  end_date: string;
  /** Seats as typed. Required, 1 or more. */
  capacity: string;
  /** The learning mode's id (Settings › Learning modes), or empty. */
  learning_mode: string;
  status: CourseBatchStatus;
  trainer: string;
  is_active: boolean;
}

const EMPTY: FormState = {
  name: "",
  batch_number: "",
  course: "",
  shifts: [],
  start_date: "",
  end_date: "",
  capacity: "",
  learning_mode: "",
  status: "upcoming",
  trainer: "",
  is_active: true,
};

/** Create/edit a course batch — a course run tied to a shift and date range. */
export function CourseBatchDialog({
  open,
  onClose,
  courseBatch,
  course,
}: {
  open: boolean;
  onClose: () => void;
  courseBatch: CourseBatch | null; // null = create
  /** A new batch starts on this course (from its course page). */
  course?: { id: number; name: string } | null;
}) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [courseSearch, setCourseSearch] = useState("");
  const [addingSlot, setAddingSlot] = useState(false);
  /** Save was pressed: show what is missing. */
  const [tried, setTried] = useState(false);

  const { hasPerm } = useAuth();
  const canAddSlot = hasPerm("course.add_batch");
  const coursesQ = useCourses(1, 50, courseSearch);
  const batchesQ = useBatches({ page_size: 100, is_active: true });
  const slots = batchesQ.data?.results ?? [];
  const modesQ = useLearningModes(open);
  // Active modes, and the batch's own even if it was switched off since.
  const modes = (modesQ.data?.results ?? []).filter(
    (m) => m.is_active || String(m.id) === form.learning_mode,
  );
  // A new batch starts on Physical (or the first mode) once the modes are in.
  useEffect(() => {
    if (!open || courseBatch || form.learning_mode) return;
    const active = (modesQ.data?.results ?? []).filter((m) => m.is_active);
    const start = active.find((m) => m.name.trim().toLowerCase() === "physical") ?? active[0];
    if (start) setForm((f) => ({ ...f, learning_mode: String(start.id) }));
  }, [open, courseBatch, form.learning_mode, modesQ.data]);
  const create = useCreateCourseBatch();
  const update = useUpdateCourseBatch();
  const saving = create.isPending || update.isPending;

  useEffect(() => {
    if (!open) return;
    setCourseSearch("");
    setTried(false);
    setForm(
      courseBatch
        ? {
            name: courseBatch.name,
            batch_number: courseBatch.batch_number ?? "",
            course: String(courseBatch.course),
            shifts: courseBatch.shifts?.length
              ? courseBatch.shifts.map((s) => String(s.shift))
              : courseBatch.batch == null
                ? []
                : [String(courseBatch.batch)],
            start_date: courseBatch.start_date ?? "",
            end_date: courseBatch.end_date ?? "",
            capacity:
              courseBatch.capacity == null ? "" : String(courseBatch.capacity),
            learning_mode: courseBatch.learning_mode == null ? "" : String(courseBatch.learning_mode),
            status: courseBatch.status,
            trainer: courseBatch.trainer ?? "",
            is_active: courseBatch.is_active,
          }
        : { ...EMPTY, course: course ? String(course.id) : "" },
    );
  }, [open, courseBatch, course]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (missing || errors.capacity || errors.dates) return;
    const payload: CourseBatchPayload = {
      name: form.name.trim(),
      batch_number: form.batch_number.trim(),
      course: Number(form.course),
      batch: Number(form.shifts[0]),
      shift_ids: form.shifts.map(Number),
      start_date: form.start_date || null,
      end_date: form.end_date || null,
      capacity: Number(form.capacity),
      learning_mode: form.learning_mode ? Number(form.learning_mode) : null,
      status: form.status,
      trainer: form.trainer.trim() || null,
      is_active: form.is_active,
    };
    if (courseBatch) {
      update.mutate(
        { id: courseBatch.id, payload },
        { onSuccess: () => onClose() },
      );
    } else {
      create.mutate(payload, { onSuccess: () => onClose() });
    }
  }

  const dateRangeInvalid =
    !!form.start_date && !!form.end_date && form.end_date < form.start_date;
  const seats = Number(form.capacity);
  const seatsTaken = courseBatch?.seats_taken ?? 0;
  const seatsNotWhole =
    form.capacity !== "" && !(Number.isInteger(seats) && seats >= 1);
  const seatsBelowTaken =
    !seatsNotWhole && form.capacity !== "" && seats < seatsTaken;
  const missing =
    !form.name.trim() || !form.course || form.shifts.length === 0 || form.capacity === "";

  const errors = {
    name: tried && !form.name.trim() ? "Enter a name." : null,
    course: tried && !form.course ? "Select a course." : null,
    batch: tried && form.shifts.length === 0 ? "Pick at least one shift." : null,
    capacity:
      tried && form.capacity === ""
        ? "Enter the number of seats."
        : seatsNotWhole
          ? "Seats must be a whole number, 1 or more."
          : seatsBelowTaken
            ? `${seatsTaken} students sit in this batch now, so it needs at least ${seatsTaken} seats.`
            : null,
    dates: dateRangeInvalid
      ? "End date cannot be before the start date."
      : null,
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {courseBatch ? `Edit ${courseBatch.name}` : "New batch"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="cohort-name" required>
                Name
              </Label>
              <Input
                id="cohort-name"
                required
                aria-invalid={!!errors.name}
                placeholder="Batch name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
              <FieldError text={errors.name} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cohort-number">Batch number</Label>
              <Input
                id="cohort-number"
                placeholder="e.g. 12"
                maxLength={50}
                value={form.batch_number}
                onChange={(e) => set("batch_number", e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label required>Course</Label>
              <Combobox
                value={form.course}
                onChange={(v) => set("course", v)}
                options={(coursesQ.data?.results ?? []).map((c) => ({
                  value: String(c.id),
                  label: c.name,
                }))}
                onSearchChange={setCourseSearch}
                loading={coursesQ.isFetching}
                selectedLabel={courseBatch?.course_name ?? course?.name ?? undefined}
                placeholder="Select course"
                searchPlaceholder="Search courses…"
                emptyText="No courses found."
              />
              <FieldError text={errors.course} />
            </div>

            <div className="grid min-w-0 gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label required>Shifts</Label>
                {canAddSlot && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() => setAddingSlot(true)}
                  >
                    <Plus className="size-3" /> New shift
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Shifts">
                {slots.map((b) => {
                  const id = String(b.id);
                  const on = form.shifts.includes(id);
                  return (
                    <Chip
                      key={b.id}
                      active={on}
                      onClick={() =>
                        set("shifts", on ? form.shifts.filter((x) => x !== id) : [...form.shifts, id])
                      }
                    >
                      {slotTimes(b) ? `${b.name} · ${slotTimes(b)}` : b.name}
                    </Chip>
                  );
                })}
                {(courseBatch?.shifts ?? [])
                  .filter((s) => !slots.some((b) => b.id === s.shift))
                  .map((s) => (
                    <Chip key={`old-${s.shift}`} active={form.shifts.includes(String(s.shift))} onClick={() => {
                      const id = String(s.shift);
                      set("shifts", form.shifts.includes(id) ? form.shifts.filter((x) => x !== id) : [...form.shifts, id]);
                    }}>
                      {s.name}
                    </Chip>
                  ))}
                {slots.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    {batchesQ.isLoading ? "Loading…" : "No shifts."}
                  </p>
                )}
              </div>
              <FieldError text={errors.batch} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="cohort-start">Start date</Label>
              <Input
                id="cohort-start"
                type="date"
                value={form.start_date}
                onChange={(e) => set("start_date", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cohort-end">End date</Label>
              <Input
                id="cohort-end"
                type="date"
                aria-invalid={!!errors.dates}
                min={form.start_date || undefined}
                value={form.end_date}
                onChange={(e) => set("end_date", e.target.value)}
              />
              <FieldError text={errors.dates} />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="cohort-capacity" required>
                Seats
              </Label>
              <Input
                id="cohort-capacity"
                type="number"
                required
                aria-invalid={!!errors.capacity}
                min={Math.max(1, seatsTaken)}
                step={1}
                inputMode="numeric"
                placeholder="25"
                value={form.capacity}
                onChange={(e) => set("capacity", e.target.value)}
              />
              <FieldError text={errors.capacity} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cohort-trainer">Trainer</Label>
              <Input
                id="cohort-trainer"
                placeholder="Trainer's name"
                value={form.trainer}
                onChange={(e) => set("trainer", e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label>Mode</Label>
              <Select
                value={form.learning_mode}
                onValueChange={(v) => set("learning_mode", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Pick a mode" />
                </SelectTrigger>
                <SelectContent>
                  {modes.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Status</Label>
              {/* Closing and reopening go through the batch's Money panel, with a reason. */}
              <Select
                value={form.status}
                onValueChange={(v) => set("status", v as CourseBatchStatus)}
                disabled={form.status === "closed"}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="upcoming">Upcoming</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  {form.status === "closed" && (
                    <SelectItem value="closed">Closed</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 sm:col-span-2">
              <Switch
                id="cohort-active"
                checked={form.is_active}
                onCheckedChange={(c) => set("is_active", c)}
              />
              <Label htmlFor="cohort-active">Active</Label>
            </div>
          </div>


          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving
                ? "Saving…"
                : courseBatch
                  ? "Save changes"
                  : "Create batch"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <BatchDialog
        open={addingSlot}
        onClose={() => setAddingSlot(false)}
        batch={null}
        onCreated={(b) => set("shifts", [...form.shifts, String(b.id)])}
      />
    </Dialog>
  );
}

function FieldError({ text }: { text: string | null }) {
  return text ? <p className="text-destructive text-xs">{text}</p> : null;
}
