import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useRole } from "@/context/role";
import { useAddActivity } from "@/hooks/use-leads";
import { formatDateTime } from "@/lib/leads-format";
import type { Lead } from "@/types/leads";

/**
 * Notes on a lead, newest first, each with who wrote it and when. Adding a
 * note keeps a new lead on New. The note typed when the lead was added
 * shows last.
 */
export function LeadNotes({ lead, heading = true }: { lead: Lead; heading?: boolean }) {
  const { can } = useRole();
  const add = useAddActivity(lead.apiId);
  const [text, setText] = useState("");
  const canAdd = can("notes.add") && lead.apiId != null;
  const notes = can("notes.view")
    ? lead.activities.filter((a) => a.type === "note" && a.id.startsWith("act-"))
    : [];

  function save() {
    const value = text.trim();
    if (!value || add.isPending) return;
    add.mutate(
      { activity_type: "note", description: value },
      {
        onSuccess: () => {
          setText("");
          toast.success("Note added");
        },
      },
    );
  }

  return (
    <section className="space-y-2">
      {heading && (
        <h3 className="font-headline text-sm font-semibold">
          Notes{notes.length > 0 && <span className="text-muted-foreground font-normal"> · {notes.length}</span>}
        </h3>
      )}
      {canAdd && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Textarea
            aria-label="Note"
            rows={2}
            value={text}
            placeholder="Add a note"
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                save();
              }
            }}
          />
          {text.trim() && (
            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="brand" loading={add.isPending}>
                Add note
              </Button>
            </div>
          )}
        </form>
      )}
      {notes.length === 0 && !lead.generalNotes ? (
        !canAdd && <p className="text-muted-foreground text-sm">No notes yet</p>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => {
            const titled = n.title && n.title !== "Note";
            return (
              <li key={n.id} className="rounded-lg border bg-amber-50/50 px-3 py-2.5 dark:bg-amber-950/10">
                {titled && <p className="text-sm font-medium">{n.title}</p>}
                {n.notes && <p className="text-sm break-words whitespace-pre-wrap">{n.notes}</p>}
                <p className="text-muted-foreground mt-1 text-xs">
                  {n.performedBy} · {formatDateTime(n.at)}
                </p>
              </li>
            );
          })}
          {lead.generalNotes && (
            <li className="bg-surface-container-low rounded-lg border px-3 py-2.5">
              <p className="text-sm break-words whitespace-pre-wrap">{lead.generalNotes}</p>
              <p className="text-muted-foreground mt-1 text-xs">
                {[lead.createdByName ?? "Added with the lead", formatDateTime(lead.createdAt)].join(" · ")}
              </p>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}
