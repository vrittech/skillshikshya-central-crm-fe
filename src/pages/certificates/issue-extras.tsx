import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { TemplatePreviewDialog } from "@/components/certificate-template-preview";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRole } from "@/context/role";
import { useCertificateTemplateRights, useCertificateTemplates } from "@/hooks/use-certificate-templates";
import { useChatNoticeOptions } from "@/hooks/use-certificates";
import { localToday } from "@/lib/seats";
import { cn } from "@/lib/utils";
import type { CertificateIssueExtras, ChatNoticeOptions, ChatTrigger } from "@/types/certificates";

const AUTO = "auto";

/** The batch hasn't finished: not closed, and no end date or one after today. */
export function batchRunning(batch: { status?: string; end_date?: string | null } | null | undefined) {
  if (!batch) return false;
  return batch.status !== "closed" && (!batch.end_date || batch.end_date > localToday());
}

/**
 * The template and Google Chat notices picked in a give, close-batch or
 * complete-shift dialog. `extras` is what to send: each field left out when
 * not set, and chat_triggers never sent by a user who can't choose them.
 */
export function useIssueExtras(open: boolean) {
  const [template, setTemplate] = useState(AUTO);
  const [triggers, setTriggers] = useState<ChatTrigger[] | null>(null);
  const notices = useChatNoticeOptions(open);
  const qc = useQueryClient();

  const reset = useCallback(() => {
    setTemplate(AUTO);
    setTriggers(null);
  }, []);
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  const n = notices.data;
  const chosen = triggers ?? n?.default ?? [];
  const canSendTriggers = !!n?.can_choose && n.chat_space_set;
  const extras: CertificateIssueExtras = {
    ...(template !== AUTO ? { template: Number(template) } : {}),
    ...(canSendTriggers && triggers ? { chatTriggers: triggers } : {}),
  };

  return {
    template,
    setTemplate,
    chosen,
    setTriggers,
    notices: n,
    extras,
    reset,
    /** A template turned off or removed since the dialog opened: refetch the picker. */
    refetchTemplates: () => void qc.invalidateQueries({ queryKey: ["certificate-templates"] }),
  };
}

export type IssueExtras = ReturnType<typeof useIssueExtras>;

/** Template picker: Automatic (and what it will be), then the active templates, the course's first. */
function TemplatePicker({ extras, courseId, open }: { extras: IssueExtras; courseId: number | null; open: boolean }) {
  const all = useCertificateTemplates({ active: true }, open);
  const linked = useCertificateTemplates({ active: true, course: courseId ?? undefined }, open && courseId != null);
  const { canPreview } = useCertificateTemplateRights();
  const [previewing, setPreviewing] = useState(false);

  const templates = useMemo(() => {
    const list = all.data?.results ?? [];
    const linkedIds = new Set((courseId != null ? (linked.data?.results ?? []) : []).map((t) => t.id));
    return [...list.filter((t) => linkedIds.has(t.id)), ...list.filter((t) => !linkedIds.has(t.id))].map((t) => ({
      ...t,
      linked: linkedIds.has(t.id),
    }));
  }, [all.data, linked.data, courseId]);

  const linkedFirst = courseId != null ? linked.data?.results?.[0] : undefined;
  const automatic = linkedFirst ?? (all.data?.results ?? []).find((t) => t.is_default) ?? null;
  const picked = extras.template === AUTO ? automatic : templates.find((t) => String(t.id) === extras.template);

  // Nothing to pick: no templates made yet, so the built-in design is used as before.
  if (all.isSuccess && templates.length === 0) return null;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <Label htmlFor="cert-template">Template</Label>
        {canPreview && picked && (
          <button
            type="button"
            className="text-brand-container cursor-pointer text-xs font-medium hover:underline"
            onClick={() => setPreviewing(true)}
          >
            Preview
          </button>
        )}
      </div>
      <Select value={extras.template} onValueChange={extras.setTemplate}>
        <SelectTrigger id="cert-template" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTO}>Automatic</SelectItem>
          {templates.map((t) => (
            <SelectItem key={t.id} value={String(t.id)}>
              {t.name}
              {t.linked ? " · this course" : t.is_default ? " · default" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {extras.template === AUTO && (
        <p className="text-muted-foreground text-xs">
          Uses {automatic ? <span className="font-medium">{automatic.name}</span> : "the built-in design"}
          {automatic && (linkedFirst ? " (linked to this course)" : " (default)")}.
        </p>
      )}
      {picked && (
        <TemplatePreviewDialog
          name={picked.name}
          html={picked.html}
          open={previewing}
          onClose={() => setPreviewing(false)}
        />
      )}
    </div>
  );
}

/** The four Chat notice checkboxes; disabled when no Chat space is saved. */
export function ChatNoticeChecks({
  options,
  value,
  onChange,
  futureHint,
  idPrefix = "chat",
}: {
  options: ChatNoticeOptions;
  value: ChatTrigger[];
  onChange: (value: ChatTrigger[]) => void;
  /** Shown under Save for future. */
  futureHint?: string;
  idPrefix?: string;
}) {
  const { can } = useRole();
  const off = !options.chat_space_set;
  const toggle = (t: ChatTrigger, on: boolean) =>
    onChange(on ? [...new Set([...value, t])] : value.filter((v) => v !== t));
  return (
    <div className="grid gap-2">
      <div className={cn("grid gap-x-4 gap-y-2 sm:grid-cols-2", off && "opacity-60")}>
        {options.options.map((o) => (
          <div key={o.value} className={cn(o.value === "save_for_future" && futureHint && "sm:col-span-2")}>
            <div className="flex items-center gap-2">
              <Checkbox
                id={`${idPrefix}-${o.value}`}
                disabled={off}
                checked={value.includes(o.value)}
                onCheckedChange={(on) => toggle(o.value, on === true)}
              />
              <Label htmlFor={`${idPrefix}-${o.value}`} className="font-normal">
                {o.label}
              </Label>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Info className="text-muted-foreground size-3.5 shrink-0" aria-label={o.help} />
                </TooltipTrigger>
                <TooltipContent>{o.help}</TooltipContent>
              </Tooltip>
            </div>
            {o.value === "save_for_future" && futureHint && (
              <p className="mt-1 pl-6 text-xs text-amber-700">{futureHint}</p>
            )}
          </div>
        ))}
      </div>
      {off && (
        <p className="text-muted-foreground text-xs">
          Set a Google Chat space on{" "}
          {can("settings.certificates") ? (
            <Link to="/settings?section=certificate" className="text-brand-container font-medium hover:underline">
              Settings › Certificate
            </Link>
          ) : (
            "Settings › Certificate"
          )}{" "}
          to use these.
        </p>
      )}
    </div>
  );
}

/**
 * The template picker and, for users who can choose, the Google Chat notices:
 * on the give, close-batch and complete-shift dialogs.
 */
export function IssueExtrasFields({
  extras,
  open,
  courseId,
  running = false,
}: {
  extras: IssueExtras;
  open: boolean;
  /** The batch's course, for the Automatic template. */
  courseId: number | null;
  /** The batch hasn't finished, so giving now counts as Save for future (give dialogs only). */
  running?: boolean;
}) {
  const n = extras.notices;
  return (
    <div className="grid gap-4">
      <TemplatePicker extras={extras} courseId={courseId} open={open} />
      {n?.can_choose && (
        <div className="grid gap-2">
          <Label>Google Chat notices</Label>
          <ChatNoticeChecks
            options={n}
            value={extras.chosen}
            onChange={extras.setTriggers}
            futureHint={running ? "This batch hasn't finished, so this certificate counts as Save for future." : undefined}
          />
        </div>
      )}
    </div>
  );
}
