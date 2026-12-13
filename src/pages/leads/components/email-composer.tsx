/**
 * Write an email to one lead or to the leads picked in the list: start from a
 * template or from scratch, add {{variables}}, see it filled for each lead,
 * then send. Replies go to the person who sent it.
 */
import { AlertTriangle, ChevronLeft, ChevronRight, Save, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { EmailFields, type EmailValue } from "@/components/email/email-fields";
import { variableLabel } from "@/components/email/variable-node";
import { EmailPreviewFrame } from "@/components/email/email-preview-frame";
import { VariableText } from "@/components/email/variable-text";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRole } from "@/context/role";
import {
  useBulkEmailCheck,
  useEmailPreview,
  useEmailTemplates,
  useSaveEmailTemplate,
  useSendBulkEmail,
  useSendLeadEmail,
} from "@/hooks/use-email";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { EmailTemplate } from "@/types/email";

export interface ComposeLead {
  id: number;
  name: string;
  email?: string | null;
  /** Addresses to pick from for one email (B2B: the organization's and its contact people's). */
  choices?: { label: string; email: string }[];
}

const SHOWN_TEMPLATES = 4;
const EMPTY: EmailValue = { subject: "", body: "" };
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

function TemplatePicker({
  templates,
  current,
  onPick,
  onManage,
}: {
  templates: EmailTemplate[];
  current: number | null;
  onPick: (t: EmailTemplate) => void;
  onManage?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const shown = templates.slice(0, SHOWN_TEMPLATES);
  const picked = templates.find((t) => t.id === current);
  // The picked one stays in view even when it is not among the most used.
  if (picked && !shown.includes(picked)) shown.push(picked);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {shown.map((t) => (
        <Chip
          key={t.id}
          active={t.id === current}
          onClick={() => onPick(t)}
          title={t.subject.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => variableLabel(k))}
        >
          {t.name}
        </Chip>
      ))}
      {(templates.length > shown.length || onManage) && (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs">
              {templates.length > shown.length ? `All templates (${templates.length})` : "Templates"}
            </Button>
          </PopoverTrigger>
          <PopoverContent portal={false} className="w-80 p-0">
            <Command>
              <CommandInput placeholder="Search templates" />
              <CommandList className="max-h-72">
                <CommandEmpty>No template found</CommandEmpty>
                {templates.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={`${t.name} ${t.subject} ${t.id}`}
                    onSelect={() => {
                      onPick(t);
                      setOpen(false);
                    }}
                    className="flex-col items-start gap-0.5"
                  >
                    <span className="font-medium">{t.name}</span>
                    <VariableText text={t.subject} className="text-muted-foreground line-clamp-1 text-xs" />
                  </CommandItem>
                ))}
              </CommandList>
              {onManage && (
                <div className="border-t p-1">
                  <Button type="button" variant="ghost" size="sm" className="w-full justify-start" onClick={onManage}>
                    Manage templates
                  </Button>
                </div>
              )}
            </Command>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

function SaveTemplate({
  value,
  template,
  canAdd,
  canChange,
  onSaved,
}: {
  value: EmailValue;
  template: EmailTemplate | undefined;
  canAdd: boolean;
  canChange: boolean;
  onSaved: (t: EmailTemplate) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const save = useSaveEmailTemplate();
  const ready = value.subject.trim() !== "" && value.body !== "";

  function run(id?: number) {
    save.mutate(
      { id, name: id != null && template ? template.name : name.trim(), ...value },
      {
        onSuccess: (t) => {
          setOpen(false);
          onSaved(t);
        },
        onError: (e) => toast.error(apiErrorMessage(e, "Could not save the template")),
      },
    );
  }

  if (!canAdd && !(canChange && template)) return null;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setName("");
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" disabled={!ready}>
          <Save /> Save as template
        </Button>
      </PopoverTrigger>
      <PopoverContent portal={false} side="top" align="start" className="w-80 space-y-3 p-3">
        {canChange && template && (
          <Button type="button" variant="outline" className="w-full" loading={save.isPending} onClick={() => run(template.id)}>
            Save changes to “{template.name}”
          </Button>
        )}
        {canAdd && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) run();
            }}
          >
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="New template name"
              maxLength={120}
              className="h-9"
            />
            <Button type="submit" disabled={!name.trim() || save.isPending}>
              Save
            </Button>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}

function Composer({ leads, onClose, onSent }: { leads: ComposeLead[]; onClose: () => void; onSent?: () => void }) {
  const navigate = useNavigate();
  const { can } = useRole();
  const single = leads.length === 1;
  const lead = leads[0];
  const withEmail = useMemo(() => leads.filter((l) => l.email), [leads]);
  const ids = useMemo(() => leads.map((l) => l.id), [leads]);

  const [text, setText] = useState<EmailValue>(EMPTY);
  const [baseline, setBaseline] = useState<EmailValue>(EMPTY);
  const [resetKey, setResetKey] = useState(0);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const choices = single ? (lead.choices ?? []) : [];
  const [to, setTo] = useState(() => choices[0]?.email ?? "");
  const [previewAt, setPreviewAt] = useState(0);
  const [pane, setPane] = useState<"write" | "preview">("write");
  const [askClose, setAskClose] = useState<null | (() => void)>(null);
  const [replaceWith, setReplaceWith] = useState<EmailTemplate | null>(null);
  const [askSend, setAskSend] = useState(false);

  const templatesQ = useEmailTemplates(can("email.templates.view"));
  const templates = templatesQ.data ?? [];
  const template = templates.find((t) => t.id === templateId);
  const previewLead = single ? lead : (withEmail[previewAt] ?? lead);
  const preview = useEmailPreview(text.subject, text.body, previewLead?.id ?? null);
  const check = useBulkEmailCheck(ids, text.subject, text.body, !single);
  const sendOne = useSendLeadEmail();
  const sendMany = useSendBulkEmail();
  const sending = sendOne.isPending || sendMany.isPending;

  const written = text.subject.trim() !== "" || text.body !== "";
  const dirty = written && (text.subject !== baseline.subject || text.body !== baseline.body);
  const unknown = preview.data?.unknown ?? [];
  const reach = single ? 1 : (check.data?.sending ?? withEmail.length);
  const address = single ? (choices.length > 0 ? to : lead.email || to.trim()) : "";
  const canSend =
    text.subject.trim() !== "" &&
    text.body !== "" &&
    unknown.length === 0 &&
    (single ? isEmail(address) : reach > 0) &&
    !sending;

  function guard(then: () => void) {
    if (dirty) setAskClose(() => then);
    else then();
  }

  function applyTemplate(t: EmailTemplate) {
    setText({ subject: t.subject, body: t.body });
    setTemplateId(t.id);
    setResetKey((k) => k + 1);
  }

  function pick(t: EmailTemplate) {
    if (t.id === templateId && !dirty) return;
    if (dirty) setReplaceWith(t);
    else applyTemplate(t);
  }

  function send() {
    if (!canSend) return;
    const body = { subject: text.subject, body: text.body, template: templateId };
    const done = {
      onSuccess: () => {
        onSent?.();
        onClose();
      },
      onError: (e: unknown) => toast.error(apiErrorMessage(e, "Could not send the email")),
    };
    const sendTo = choices.length > 0 ? (to === lead.email ? undefined : to) : lead.email ? undefined : to.trim();
    if (single) sendOne.mutate({ leadId: lead.id, ...body, to: sendTo }, done);
    else sendMany.mutate({ leads: ids, ...body }, done);
  }

  const noEmail = check.data?.no_email ?? leads.filter((l) => !l.email).map((l) => ({ id: l.id, name: l.name }));
  const missing = single
    ? (preview.data?.missing ?? []).map((m) => m.label)
    : (check.data?.missing ?? []).map((m) => `${m.label} (${m.leads})`);

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && guard(onClose)}>
        <DialogContent
          className="flex h-[92dvh] max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl sm:p-0"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              if (single) send();
              else if (canSend) setAskSend(true);
            }
          }}
        >
          <DialogHeader className="border-b px-6 py-4">
            <DialogTitle className="truncate">
              {single ? `Email ${lead.name}` : `Email ${leads.length} leads`}
            </DialogTitle>
            <DialogDescription className="sr-only">Write an email</DialogDescription>
          </DialogHeader>

          <div className="flex gap-1 border-b px-6 lg:hidden" role="tablist">
            {(["write", "preview"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={pane === p}
                onClick={() => setPane(p)}
                className={cn(
                  "-mb-px border-b-2 px-3 py-2.5 text-sm font-medium capitalize",
                  pane === p ? "border-primary text-foreground" : "text-muted-foreground border-transparent",
                )}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
            <div className={cn("flex min-h-0 flex-col gap-4 overflow-y-auto px-6 py-5", pane !== "write" && "max-lg:hidden")}>
              <div className="flex items-center gap-3 text-sm">
                <span className="text-muted-foreground w-16 shrink-0">To</span>
                {single && choices.length > 0 ? (
                  <span className="flex min-w-0 flex-wrap gap-1.5" role="radiogroup" aria-label="To">
                    {choices.map((c) => (
                      <button
                        key={c.email}
                        type="button"
                        role="radio"
                        aria-checked={to === c.email}
                        onClick={() => setTo(c.email)}
                        title={c.email}
                        className={cn(
                          "cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                          to === c.email
                            ? "border-brand bg-brand-fixed-dim/20 text-brand-container"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {c.label} <span className="font-normal opacity-75">&lt;{c.email}&gt;</span>
                      </button>
                    ))}
                  </span>
                ) : single ? (
                  lead.email ? (
                    <span className="min-w-0 truncate">
                      {lead.name} <span className="text-muted-foreground">&lt;{lead.email}&gt;</span>
                    </span>
                  ) : (
                    <Input
                      type="email"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      placeholder="Email address"
                      aria-label="Email address"
                      aria-invalid={to.trim() !== "" && !isEmail(to)}
                      className="h-9 max-w-sm"
                    />
                  )
                ) : (
                  <span className="flex min-w-0 flex-wrap items-center gap-x-2">
                    <span>
                      {reach} lead{reach === 1 ? "" : "s"}
                    </span>
                    {noEmail.length > 0 && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button type="button" className="text-amber-600 underline-offset-2 hover:underline">
                            {noEmail.length} without email left out
                          </button>
                        </PopoverTrigger>
                        <PopoverContent portal={false} className="max-h-64 w-64 overflow-y-auto p-3 text-sm">
                          <ul className="space-y-1">
                            {noEmail.map((l) => (
                              <li key={l.id} className="truncate">
                                {l.name}
                              </li>
                            ))}
                          </ul>
                        </PopoverContent>
                      </Popover>
                    )}
                  </span>
                )}
              </div>

              {templates.length > 0 && (
                <div className="flex items-start gap-3 text-sm">
                  <span className="text-muted-foreground w-16 shrink-0 pt-1">Template</span>
                  <TemplatePicker
                    templates={templates}
                    current={templateId}
                    onPick={pick}
                    onManage={can("email.templates.view") ? () => guard(() => navigate("/email-templates")) : undefined}
                  />
                </div>
              )}

              <EmailFields
                value={text}
                resetKey={resetKey}
                values={preview.data?.values}
                className="flex-1"
                onChange={(v, reset) => {
                  setText(v);
                  if (reset) setBaseline(v);
                }}
              />

              {(missing.length > 0 || unknown.length > 0) && (
                <div className="space-y-1 text-xs">
                  {missing.length > 0 && (
                    <p className="flex items-start gap-1.5 text-amber-700 dark:text-amber-500">
                      <AlertTriangle className="mt-px size-3.5 shrink-0" />
                      {single ? "Blank for this lead" : "Blank for some leads"}: {missing.join(", ")}
                    </p>
                  )}
                  {unknown.length > 0 && (
                    <p className="text-destructive flex items-start gap-1.5">
                      <AlertTriangle className="mt-px size-3.5 shrink-0" />
                      Not a variable: {unknown.map((k) => `{{${k}}}`).join(", ")}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div
              className={cn(
                "bg-muted/40 flex min-h-0 flex-col gap-3 px-4 py-4 lg:border-l",
                pane !== "preview" && "max-lg:hidden",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Preview</span>
                {!single && withEmail.length > 1 && (
                  <div className="flex min-w-0 items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="Previous lead"
                      disabled={previewAt === 0}
                      onClick={() => setPreviewAt((i) => i - 1)}
                    >
                      <ChevronLeft />
                    </Button>
                    <span className="min-w-0 truncate text-xs">
                      {previewLead?.name}{" "}
                      <span className="text-muted-foreground">
                        {previewAt + 1}/{withEmail.length}
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="Next lead"
                      disabled={previewAt >= withEmail.length - 1}
                      onClick={() => setPreviewAt((i) => i + 1)}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                )}
              </div>
              <div className="bg-background rounded-md border px-3 py-2 text-sm">
                <span className="text-muted-foreground">Subject: </span>
                <span className="font-medium">{preview.data?.subject || "—"}</span>
              </div>
              <EmailPreviewFrame
                html={preview.data?.html}
                loading={preview.isFetching}
                className="min-h-[420px] flex-1"
              />
            </div>
          </div>

          <DialogFooter className="items-center border-t px-6 py-3 sm:justify-between">
            <SaveTemplate
              value={text}
              template={template}
              canAdd={can("email.templates.add")}
              canChange={can("email.templates.change")}
              onSaved={(t) => {
                setTemplateId(t.id);
                setBaseline(text);
              }}
            />
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={() => guard(onClose)} disabled={sending}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="brand"
                loading={sending}
                disabled={!canSend}
                onClick={() => (single ? send() : setAskSend(true))}
              >
                <Send /> {single ? "Send" : `Send to ${reach}`}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={askClose != null} onOpenChange={(o) => !o && setAskClose(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this email?</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">What you wrote is not saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep writing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                const then = askClose;
                setAskClose(null);
                then?.();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={replaceWith != null} onOpenChange={(o) => !o && setReplaceWith(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace what you wrote with “{replaceWith?.name}”?</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">The subject and email are replaced.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (replaceWith) applyTemplate(replaceWith);
                setReplaceWith(null);
              }}
            >
              Replace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={askSend} onOpenChange={setAskSend}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send this email to {reach} lead{reach === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription className={cn(noEmail.length === 0 && "sr-only")}>
              {noEmail.length > 0
                ? `${noEmail.length} without an email address ${noEmail.length === 1 ? "is" : "are"} left out.`
                : "Each lead gets their own copy."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={sending}
              onClick={(e) => {
                e.preventDefault();
                send();
              }}
            >
              {sending ? "Sending…" : "Send"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** The email window; it starts empty each time it opens. */
export function EmailComposer({
  open,
  leads,
  onClose,
  onSent,
}: {
  open: boolean;
  leads: ComposeLead[];
  onClose: () => void;
  onSent?: () => void;
}) {
  if (!open || leads.length === 0) return null;
  return <Composer leads={leads} onClose={onClose} onSent={onSent} />;
}
