import { RefreshCcw } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ErrorState } from "@/components/states/error-state";
import { useBranches } from "@/hooks/use-branches";
import {
  useCheckOrbitChatNow,
  useOrbitChatSettings,
  useOrbitChatSwitch,
  useRemoveOrbitChat,
  useSaveOrbitChat,
  useTestOrbitChat,
} from "@/hooks/use-orbitchat";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import type { OrbitChatSettings, OrbitChatTestResult } from "@/types/orbitchat";
import { FieldError, LastSaved, ResultLine, SourceBadge } from "./system-settings-parts";
import { SECRET_PLACEHOLDER, fieldErrorsOf } from "./system-settings-utils";

/** Orbit chat: new chat contacts with a phone number become leads. */
export function OrbitChatSettingsPanel() {
  const query = useOrbitChatSettings();

  if (query.isLoading) {
    return (
      <Card>
        <CardContent className="space-y-3 py-6">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    );
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        description={apiErrorMessage(query.error, "Couldn't load these settings.")}
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <OrbitChatForm key={`${query.data.updated_at}-${query.data.email}`} settings={query.data} />;
}

type Errors = { email?: string; password?: string; branch_id?: string };

function testLine(result: OrbitChatTestResult) {
  if (!result.ok) return result.error;
  const parts = ["Connected"];
  if (result.total != null) parts.push(`${result.total.toLocaleString()} contacts`);
  if (result.latest) parts.push(`${result.with_phone} of the newest ${result.latest} have a phone number`);
  parts.push(`${result.ms} ms`);
  return parts.join(" · ");
}

function OrbitChatForm({ settings }: { settings: OrbitChatSettings }) {
  const save = useSaveOrbitChat();
  const remove = useRemoveOrbitChat();
  const test = useTestOrbitChat();
  const toggle = useOrbitChatSwitch();
  const checkNow = useCheckOrbitChatNow();
  const branchesQ = useBranches(1, 100);
  const [email, setEmail] = useState(settings.email);
  const [password, setPassword] = useState("");
  const [branch, setBranch] = useState(settings.branch ? String(settings.branch.id) : "");
  const [errors, setErrors] = useState<Errors>({});
  const [confirmRemove, setConfirmRemove] = useState(false);

  const branches = useMemo(() => {
    const active = (branchesQ.data?.results ?? []).filter((b) => b.is_active);
    // The saved branch stays in the list even if it is no longer active.
    const saved = settings.branch;
    return saved && !active.some((b) => b.id === saved.id) ? [saved, ...active] : active;
  }, [branchesQ.data, settings.branch]);

  function clearError(field: keyof Errors) {
    setErrors((e) => ({ ...e, [field]: undefined }));
  }

  function check(fields: (keyof Errors)[]) {
    const next: Errors = {};
    if (fields.includes("email") && !email.trim()) next.email = "Enter the email.";
    if (fields.includes("password") && !password && !settings.password_set) next.password = "Enter the password.";
    if (fields.includes("branch_id") && !branch) next.branch_id = "Pick a branch.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function onSave(event: React.FormEvent) {
    event.preventDefault();
    if (!check(["email", "password", "branch_id"])) return;
    save.mutate(
      { email: email.trim(), password, branch_id: Number(branch) },
      {
        onError: (err) => {
          const fields = fieldErrorsOf(err);
          setErrors({ email: fields.email, password: fields.password, branch_id: fields.branch_id });
          if (!fields.email && !fields.password && !fields.branch_id) {
            toast.error(apiErrorMessage(err, "Couldn't save the settings"));
          }
        },
      },
    );
  }

  function onTest() {
    if (!check(["email", "password"])) return;
    test.mutate({ email: email.trim(), password });
  }

  const enabled = toggle.isPending ? toggle.variables : settings.is_enabled;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle className="text-base">Orbit chat</CardTitle>
        <SourceBadge source={settings.source} />
      </CardHeader>
      <CardContent>
        <form onSubmit={onSave} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="orbitchat-email" required>
                Email
              </Label>
              <Input
                id="orbitchat-email"
                type="email"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!errors.email}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError("email");
                  test.reset();
                }}
              />
              <FieldError text={errors.email} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="orbitchat-password" required={!settings.password_set}>
                Password
              </Label>
              <Input
                id="orbitchat-password"
                type="password"
                autoComplete="new-password"
                placeholder={settings.password_set ? SECRET_PLACEHOLDER : ""}
                aria-invalid={!!errors.password}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError("password");
                  test.reset();
                }}
              />
              <FieldError text={errors.password} />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="orbitchat-branch" required>
              Branch for new leads
            </Label>
            <Select
              value={branch}
              onValueChange={(value) => {
                setBranch(value);
                clearError("branch_id");
              }}
            >
              <SelectTrigger id="orbitchat-branch" className="w-full sm:w-72" aria-invalid={!!errors.branch_id}>
                <SelectValue placeholder="Pick a branch" />
              </SelectTrigger>
              <SelectContent>
                {branches.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError text={errors.branch_id} />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button loading={save.isPending} type="submit" variant="brand" disabled={save.isPending}>
              Save
            </Button>
            <Button loading={test.isPending} type="button" variant="outline" onClick={onTest} disabled={test.isPending}>
              Test connection
            </Button>
            {settings.ready && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmRemove(true)}
                disabled={remove.isPending}
              >
                Remove account
              </Button>
            )}
            <div className="ml-auto">
              <LastSaved at={settings.updated_at} by={settings.updated_by_name} />
            </div>
          </div>

          {test.data && <ResultLine ok={test.data.ok}>{testLine(test.data)}</ResultLine>}
        </form>

        {settings.ready && (
          <div className="mt-6 space-y-3 border-t pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Switch
                  id="orbitchat-on"
                  checked={enabled}
                  disabled={toggle.isPending}
                  onCheckedChange={(on) => toggle.mutate(on)}
                />
                <Label htmlFor="orbitchat-on">Import new leads</Label>
              </div>
              {settings.is_enabled && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={checkNow.isPending}
                  disabled={checkNow.isPending}
                  onClick={() => checkNow.mutate()}
                >
                  {!checkNow.isPending && <RefreshCcw className="size-3.5" />}
                  Check now
                </Button>
              )}
            </div>

            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
              {settings.is_enabled && settings.sync_from && (
                <Stat label="On since" value={formatDateTime(settings.sync_from)} />
              )}
              <Stat label="Last checked" value={settings.last_run_at ? formatDateTime(settings.last_run_at) : "Not yet"} />
              <Stat label="Leads from Orbit chat" value={settings.leads_made.toLocaleString()} />
            </dl>

            {settings.last_error && <ResultLine ok={false}>{settings.last_error}</ResultLine>}
          </div>
        )}
      </CardContent>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the Orbit chat account?</AlertDialogTitle>
            <AlertDialogDescription>New chat contacts stop coming in as leads until it is saved again.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => remove.mutate()}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}
