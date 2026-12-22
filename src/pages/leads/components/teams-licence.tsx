import { Eye, EyeOff, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { Chip } from "@/components/chips";
import { EmailPreviewFrame } from "@/components/email/email-preview-frame";
import { ReasonDialog } from "@/components/reason-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/context/auth";
import {
  useEditLicence,
  useFreeLicence,
  useGiveLicence,
  useSendTeamsDetails,
  useSendTeamsWelcome,
  useTeamsWelcomePreview,
  useTeamsAccounts,
  useTeamsStudents,
} from "@/hooks/use-teams";
import { formatDate } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { teamsService } from "@/services/teams.service";
import type { ApiEnrollment, ApiTeamsState } from "@/types/leads-api";
import { useResendTeamsEmail } from "./use-resend-teams-email";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STATE_STYLE: Record<ApiTeamsState, string> = {
  ready: "bg-secondary text-secondary-foreground",
  in_use: "bg-emerald-500/15 text-emerald-700",
  safe_to_remove: "bg-sky-500/10 text-sky-700",
  action_required: "bg-amber-500/10 text-amber-700",
  retired: "text-muted-foreground border-border",
};

/** The account's state, with the reason when there is one. */
export function TeamsStateBadge({
  state,
  label,
  reason,
}: {
  state: ApiTeamsState;
  label: string;
  reason?: string;
}) {
  const showReason = reason && state !== "retired";
  return (
    <Badge
      variant="outline"
      className={cn("border-transparent", STATE_STYLE[state])}
    >
      {label}
      {showReason ? ` · ${reason}` : ""}
    </Badge>
  );
}

/** A password box with a show/hide eye. */
export function PasswordInput({
  id,
  value,
  onChange,
  placeholder,
  onReveal,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** Shows the saved password when the box is empty. */
  onReveal?: () => Promise<string>;
}) {
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={shown ? "text" : "password"}
        className="pr-10 font-mono"
        autoComplete="new-password"
        spellCheck={false}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        aria-label={shown ? "Hide password" : "Show password"}
        className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1"
        onClick={async () => {
          if (!shown && !value && onReveal) {
            setLoading(true);
            try {
              onChange(await onReveal());
            } finally {
              setLoading(false);
            }
          }
          setShown((v) => !v);
        }}
      >
        {loading ? (
          <Spinner className="size-4" />
        ) : shown ? (
          <EyeOff className="size-4" />
        ) : (
          <Eye className="size-4" />
        )}
      </button>
    </div>
  );
}

type EditableLicence = {
  id: number;
  account: string;
  is_coding?: boolean;
  has_password?: boolean;
};

/**
 * Add a Teams licence (the sign-in is emailed to the student) or edit one.
 * Pass `enrollment` to add for that student; leave it out to pick a student.
 * "Teams later" sends only the welcome email, for a student whose Teams access
 * waits for payment; adding the licence later sends the sign-in as usual.
 */
export function TeamsLicenceDialog({
  open,
  onClose,
  enrollment,
  name,
  courseIsCoding,
  licence,
}: {
  open: boolean;
  onClose: () => void;
  enrollment?: number;
  name?: string;
  courseIsCoding?: boolean;
  licence?: EditableLicence | null;
}) {
  const editing = licence != null;
  const [student, setStudent] = useState("");
  const [search, setSearch] = useState("");
  const [account, setAccount] = useState("");
  const [password, setPassword] = useState("");
  const [coding, setCoding] = useState(false);
  const [later, setLater] = useState(false);
  const [note, setNote] = useState("");
  const give = useGiveLicence();
  const welcome = useSendTeamsWelcome();
  const preview = useTeamsWelcomePreview();
  // Teams later: the email is shown first, then sent from the preview.
  const [previewing, setPreviewing] = useState(false);
  const edit = useEditLicence();
  const pickStudent = open && !editing && enrollment == null;
  const students = useTeamsStudents(search, pickStudent);
  const ready = useTeamsAccounts({ state: "ready" }, open);
  const readyAccounts = (ready.data ?? [])
    .map((a) => a.email)
    .filter((e) => e !== account)
    .slice(0, 3);

  useEffect(() => {
    if (!open) return;
    setStudent("");
    setSearch("");
    setAccount(licence?.account ?? "");
    setPassword("");
    setCoding(licence?.is_coding ?? courseIsCoding ?? false);
    setLater(false);
    setNote("");
    setPreviewing(false);
  }, [open, licence, courseIsCoding]);

  const options = (students.data ?? []).map((s) => ({
    value: String(s.enrollment),
    label: `${s.name} · ${s.course_name}${s.batch_name ? ` · ${s.batch_name}` : ""}`,
  }));
  const target = enrollment ?? (student ? Number(student) : null);
  const emailOk = EMAIL.test(account.trim());
  const passwordOk = editing ? true : password.trim() !== "";
  const valid = later
    ? target != null
    : emailOk && passwordOk && (editing || target != null);
  const pending = give.isPending || edit.isPending || preview.isPending;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (later && target != null) {
      preview.mutate(
        { enrollment: target, note: note.trim() },
        { onSuccess: () => setPreviewing(true) },
      );
    } else if (editing) {
      edit.mutate(
        {
          id: licence.id,
          account_email: account.trim(),
          password,
          is_coding: coding,
        },
        { onSuccess: onClose },
      );
    } else if (target != null) {
      give.mutate(
        {
          enrollment: target,
          account_email: account.trim(),
          password,
          is_coding: coding,
          send_details: true,
        },
        { onSuccess: onClose },
      );
    }
  }

  const shown = previewing ? preview.data : undefined;
  if (shown && target != null) {
    return (
      <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="flex max-h-[92vh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Check the welcome email</DialogTitle>
            <DialogDescription>
              Nothing is sent until you press Send.
            </DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted-foreground">To</dt>
            <dd className="font-mono">{shown.to || "No email address"}</dd>
            {shown.cc.length > 0 && (
              <>
                <dt className="text-muted-foreground">Cc</dt>
                <dd className="font-mono">{shown.cc.join(", ")}</dd>
              </>
            )}
            <dt className="text-muted-foreground">Subject</dt>
            <dd className="font-medium">{shown.subject}</dd>
          </dl>
          <EmailPreviewFrame
            html={shown.html}
            className="h-[60vh] min-h-[320px]"
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPreviewing(false)}
            >
              Edit
            </Button>
            <Button
              variant="brand"
              loading={welcome.isPending}
              disabled={!shown.to || welcome.isPending}
              onClick={() =>
                welcome.mutate(
                  { enrollment: target, note: note.trim() },
                  { onSuccess: onClose },
                )
              }
            >
              Send welcome email
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {editing ? "Edit Teams licence" : "Add Teams licence"}
          </DialogTitle>
          {name && <DialogDescription>{name}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 py-2">
          {!editing && (
            <label className="flex items-start justify-between gap-3 text-sm font-medium">
              <span className="grid gap-0.5">
                Teams later
                <span className="text-muted-foreground text-xs font-normal">
                  Payment pending: send only the welcome email. The sign-in goes
                  when you add the licence.
                </span>
              </span>
              <Switch checked={later} onCheckedChange={setLater} />
            </label>
          )}
          {!later && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="teams-email" required>
                  Teams email
                </Label>
                <Input
                  id="teams-email"
                  type="email"
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  placeholder="student1788@skillshikshya.com"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  aria-invalid={account !== "" && !emailOk}
                />
                {readyAccounts.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {readyAccounts.map((email) => (
                      <Chip key={email} onClick={() => setAccount(email)}>
                        <span className="font-mono">{email}</span>
                      </Chip>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="teams-password" required={!editing}>
                  Teams password
                </Label>
                <PasswordInput
                  id="teams-password"
                  value={password}
                  onChange={setPassword}
                  placeholder={
                    editing && licence.has_password ? "Saved" : undefined
                  }
                  onReveal={
                    editing && licence.has_password
                      ? () => teamsService.password(licence.id)
                      : undefined
                  }
                />
              </div>
            </>
          )}
          {pickStudent && (
            <div className="grid gap-2">
              <Label required>Student</Label>
              <Combobox
                value={student}
                onChange={(v) => {
                  setStudent(v);
                  const picked = students.data?.find(
                    (s) => String(s.enrollment) === v,
                  );
                  if (picked) setCoding(picked.is_coding);
                }}
                options={options}
                onSearchChange={setSearch}
                loading={students.isFetching && !students.data}
                placeholder="Pick a student"
                searchPlaceholder="Name, email or phone"
                emptyText="No student in a batch without Teams"
              />
            </div>
          )}
          {later ? (
            <div className="grid gap-2">
              <Label htmlFor="teams-note">Note to the student</Label>
              <Textarea
                id="teams-note"
                rows={4}
                maxLength={2000}
                placeholder="e.g. Your MS Teams access will be shared once the first instalment of NPR 10,000 is paid."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                Optional. The email already says Teams access follows once
                payment is complete, and shows the amount due.
              </p>
            </div>
          ) : (
            <label className="flex items-center justify-between gap-3 text-sm font-medium">
              Coding course
              <Switch checked={coding} onCheckedChange={setCoding} />
            </label>
          )}
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Back
            </Button>
            <Button
              type="submit"
              variant="brand"
              loading={pending}
              disabled={!valid || pending}
            >
              {editing
                ? "Save"
                : later
                  ? "Preview email"
                  : "Add and send email"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SendTeamsDetailsDialog({
  licence,
  onClose,
}: {
  licence: { id: number; account: string } | null;
  onClose: () => void;
}) {
  const [password, setPassword] = useState("");
  const send = useSendTeamsDetails();

  useEffect(() => {
    if (licence) setPassword("");
  }, [licence]);

  return (
    <Dialog open={licence != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Send sign-in email</DialogTitle>
          {licence && (
            <DialogDescription className="font-mono">
              {licence.account}
            </DialogDescription>
          )}
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="teams-resend-password" required>
            Teams password
          </Label>
          <PasswordInput
            id="teams-resend-password"
            value={password}
            onChange={setPassword}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Back
          </Button>
          <Button
            loading={send.isPending}
            variant="brand"
            disabled={!password.trim() || send.isPending}
            onClick={() =>
              licence &&
              send.mutate({ id: licence.id, password }, { onSuccess: onClose })
            }
          >
            Send
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function FreeLicenceDialog({
  licence,
  onClose,
}: {
  licence: { id: number; account: string } | null;
  onClose: () => void;
}) {
  const free = useFreeLicence();
  return (
    <ReasonDialog
      open={licence != null}
      onClose={onClose}
      title="Take back Teams licence"
      description={licence?.account}
      confirmLabel="Take back"
      destructive
      pending={free.isPending}
      onConfirm={(reason) =>
        licence &&
        free.mutate({ id: licence.id, reason }, { onSuccess: onClose })
      }
    />
  );
}

/** The student's Teams licence on the enrollment card: its state, Add, Edit, Resend email, Take back. */
export function TeamsLicenceLine({
  enrollment,
  canManage,
}: {
  enrollment: ApiEnrollment;
  canManage: boolean;
}) {
  const { hasPerm } = useAuth();
  const [giving, setGiving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [freeing, setFreeing] = useState(false);
  const { resend, pending, dialog } = useResendTeamsEmail();
  const licence = enrollment.teams_licence ?? null;
  const canGive =
    canManage &&
    hasPerm("lead.add_teamslicence") &&
    enrollment.seat_state === "seated";
  const canSend = canManage && hasPerm("lead.add_teamslicence");
  const canChange = canManage && hasPerm("lead.change_teamslicence");

  if (!licence && !canGive) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground">Teams</span>
          {licence ? (
            <>
              <span className="font-mono font-medium">{licence.account}</span>
              <TeamsStateBadge
                state={licence.state}
                label={licence.state_label}
                reason={licence.reason}
              />
              {licence.is_coding && <Badge variant="secondary">Coding</Badge>}
            </>
          ) : (
            "—"
          )}
        </p>
        {licence && (
          <p className="text-muted-foreground text-xs">
            Given {formatDate(licence.assigned_at)}
            {licence.details_sent_at
              ? ` · Email sent ${formatDate(licence.details_sent_at)}`
              : " · Email not sent"}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1">
        {licence ? (
          <>
            {canSend && (
              <Button
                size="sm"
                variant="ghost"
                loading={pending === licence.id}
                onClick={() => resend(licence)}
              >
                <Mail />
                Resend email
              </Button>
            )}
            {canChange && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing(true)}
              >
                Edit
              </Button>
            )}
            {canChange && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFreeing(true)}
              >
                Take back
              </Button>
            )}
          </>
        ) : (
          canGive && (
            <Button size="sm" variant="ghost" onClick={() => setGiving(true)}>
              Add Teams licence
            </Button>
          )
        )}
      </div>
      <TeamsLicenceDialog
        enrollment={enrollment.id}
        name={enrollment.student_name ?? enrollment.lead_name}
        courseIsCoding={enrollment.course_is_coding}
        open={giving || editing}
        licence={editing ? licence : null}
        onClose={() => {
          setGiving(false);
          setEditing(false);
        }}
      />
      {dialog}
      <FreeLicenceDialog
        licence={freeing ? licence : null}
        onClose={() => setFreeing(false)}
      />
    </div>
  );
}
