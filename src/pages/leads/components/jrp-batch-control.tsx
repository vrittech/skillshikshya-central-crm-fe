import { PencilLine } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/auth";
import { useCourseBatches } from "@/hooks/use-batches";
import { useUpdateLead } from "@/hooks/use-leads";
import { fieldErrorsOf } from "@/lib/api";
import { formatDate } from "@/lib/leads-format";
import { batchOption } from "@/lib/seats";

/**
 * A JRP lead's batch, picked at Add student (preferred_batch): shown with a
 * pencil to change it. Needs a course; the batches are its upcoming and
 * running ones, and seeing them needs the batches right.
 */
export function JrpBatchControl({
  leadId,
  courseId,
  batchId,
  batchName,
  canEdit,
}: {
  leadId: number;
  courseId: number | null | undefined;
  batchId: number | null | undefined;
  batchName: string | null | undefined;
  canEdit: boolean;
}) {
  const { hasPerm } = useAuth();
  const [open, setOpen] = useState(false);
  const editable = canEdit && courseId != null && hasPerm("course.view_coursebatch");
  return (
    <span className="inline-flex items-center gap-1">
      {batchName ?? (courseId == null ? "Pick the course first" : "Not picked")}
      {editable && (
        <Button
          variant="ghost"
          size="icon"
          className="size-6"
          aria-label="Change batch"
          title="Change batch"
          onClick={() => setOpen(true)}
        >
          <PencilLine className="size-3.5" />
        </Button>
      )}
      {editable && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent className="sm:max-w-md">
            {open && (
              <PickForm
                leadId={leadId}
                courseId={courseId}
                batchId={batchId ?? null}
                batchName={batchName ?? null}
                onClose={() => setOpen(false)}
              />
            )}
          </DialogContent>
        </Dialog>
      )}
    </span>
  );
}

function PickForm({
  leadId,
  courseId,
  batchId,
  batchName,
  onClose,
}: {
  leadId: number;
  courseId: number;
  batchId: number | null;
  batchName: string | null;
  onClose: () => void;
}) {
  const [value, setValue] = useState(batchId != null ? String(batchId) : "");
  const [error, setError] = useState<string | null>(null);
  const batchesQ = useCourseBatches({
    course: courseId,
    page_size: 100,
    status: ["upcoming", "running"],
    ordering: "start_date",
  });
  const options = (batchesQ.isPlaceholderData ? [] : (batchesQ.data?.results ?? [])).map((b) => ({
    value: String(b.id),
    label: [batchOption(b), b.start_date ? `starts ${formatDate(b.start_date)}` : null].filter(Boolean).join(" · "),
  }));
  const update = useUpdateLead();

  function save(next: string) {
    setError(null);
    update.mutate(
      { id: leadId, payload: { preferred_batch: next ? Number(next) : null } },
      {
        onSuccess: onClose,
        onError: (e) => setError(fieldErrorsOf(e).preferred_batch ?? null),
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>JRP batch</DialogTitle>
        <DialogDescription>The batch they&apos;ll join. It&apos;s picked for them when they enroll.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2 py-2">
        <Label>Batch</Label>
        <Combobox
          value={value}
          onChange={(v) => {
            setValue(v);
            setError(null);
          }}
          options={options}
          placeholder={batchesQ.isLoading ? "Loading batches…" : "Select batch"}
          searchPlaceholder="Search batches…"
          emptyText="No upcoming or running batches for this course."
          loading={batchesQ.isFetching}
          selectedLabel={value && value === String(batchId ?? "") ? (batchName ?? undefined) : undefined}
        />
        {error && <p className="text-destructive text-xs">{error}</p>}
      </div>
      <DialogFooter className="gap-2 sm:justify-between">
        {batchId != null ? (
          <Button variant="ghost" onClick={() => save("")} disabled={update.isPending}>
            Clear batch
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            loading={update.isPending}
            disabled={update.isPending || !value || value === String(batchId ?? "")}
            onClick={() => save(value)}
          >
            Save
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
