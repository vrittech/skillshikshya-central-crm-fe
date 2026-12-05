import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAssignMe } from "@/hooks/use-leads";
import type { CounselorOf } from "./use-counselor-check";

/** Asks the user to assign themselves as the lead's counselor; Assign me does it. */
export function AssignYourselfDialog({
  lead,
  open,
  onCancel,
  onAssigned,
}: {
  lead: CounselorOf | null | undefined;
  open: boolean;
  onCancel: () => void;
  onAssigned: () => void;
}) {
  const assignMe = useAssignMe();
  const name = lead?.fullName?.trim() || "this lead";
  const other = lead?.assignedTo ? lead.assignedToName || "Another counselor" : null;

  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !assignMe.isPending && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{other ? "Another counselor is assigned" : "No counselor assigned"}</AlertDialogTitle>
          <AlertDialogDescription>
            {other
              ? `${other} is the counselor for ${name}. Do you want to assign yourself?`
              : `Assign yourself as the counselor for ${name} to log a call.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={assignMe.isPending}>Cancel</AlertDialogCancel>
          <Button
            variant="brand"
            loading={assignMe.isPending}
            disabled={lead?.apiId == null || assignMe.isPending}
            onClick={() => {
              if (lead?.apiId != null) assignMe.mutate(lead.apiId, { onSuccess: onAssigned });
            }}
          >
            Assign me
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
