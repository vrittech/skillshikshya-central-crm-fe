import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Switch } from "@/components/ui/switch";
import { useGroups } from "@/hooks/use-groups";
import { MultiCombobox } from "@/components/ui/multi-combobox";
import { useRegisterUser, useUpdateUser } from "@/hooks/use-users";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useWorkspaceOptions } from "@/hooks/use-workspaces";
import { fieldErrorsOf } from "@/lib/api";
import type { RegisterPayload, User } from "@/types";

const WEEKDAYS = [
  { key: "work_sun", label: "Sun" },
  { key: "work_mon", label: "Mon" },
  { key: "work_tue", label: "Tue" },
  { key: "work_wed", label: "Wed" },
  { key: "work_thu", label: "Thu" },
  { key: "work_fri", label: "Fri" },
  { key: "work_sat", label: "Sat" },
] as const;

type WorkDayKey = (typeof WEEKDAYS)[number]["key"];

interface FormState {
  name: string;
  email: string;
  phone: string;
  designation: string;
  groups: string[]; // role (group) ids; a user can have several
  workspaces: string[]; // workspace ids this user may open
  daily_call_target_min: string;
  monthly_enrollment_target: string;
  shift_start: string;
  shift_end: string;
  custom_weekly_offs: boolean;
  work_sun: boolean;
  work_mon: boolean;
  work_tue: boolean;
  work_wed: boolean;
  work_thu: boolean;
  work_fri: boolean;
  work_sat: boolean;
  exclude_from_calls: boolean;
  exclude_from_enrollment: boolean;
  is_active: boolean;
}

const emptyForm: FormState = {
  name: "",
  email: "",
  phone: "",
  designation: "",
  groups: [],
  workspaces: [],
  daily_call_target_min: "",
  monthly_enrollment_target: "",
  shift_start: "09:00",
  shift_end: "18:00",
  custom_weekly_offs: false,
  work_sun: false,
  work_mon: true,
  work_tue: true,
  work_wed: true,
  work_thu: true,
  work_fri: true,
  work_sat: false,
  exclude_from_calls: false,
  exclude_from_enrollment: false,
  is_active: true,
};

function toForm(user: User): FormState {
  return {
    name: user.name,
    email: user.email,
    phone: user.phone ?? "",
    designation: user.designation ?? "",
    groups: (user.groups ?? []).map(String),
    workspaces: (user.workspaces ?? []).map(String),
    daily_call_target_min:
      user.daily_call_target_min != null ? String(user.daily_call_target_min) : "",
    monthly_enrollment_target: user.monthly_enrollment_target ?? "",
    shift_start: user.shift_start?.slice(0, 5) ?? "",
    shift_end: user.shift_end?.slice(0, 5) ?? "",
    custom_weekly_offs: user.custom_weekly_offs,
    work_sun: user.work_sun,
    work_mon: user.work_mon,
    work_tue: user.work_tue,
    work_wed: user.work_wed,
    work_thu: user.work_thu,
    work_fri: user.work_fri,
    work_sat: user.work_sat,
    exclude_from_calls: user.exclude_from_calls,
    exclude_from_enrollment: user.exclude_from_enrollment,
    is_active: user.is_active,
  };
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: User | null; // null = register new
}) {
  const isEdit = user != null;
  const { user: currentUser } = useAuth();
  const { can } = useRole();
  const isSelf = isEdit && user.id === currentUser?.id;
  // Roles, workspaces and active follow the user rights, never on my own profile
  // (the server refuses changing your own). Hidden fields are left out of the
  // payload, or they would wipe what the user has.
  const canAssign = !isSelf && (isEdit ? can("users.manage") : can("users.add"));
  const showRoles = canAssign;
  // The super admin opens every workspace, so theirs needs no picking.
  const showWorkspacesField = canAssign && !(isEdit && user.is_super_admin);
  const showActive = isEdit && !isSelf && can("users.manage");
  const [form, setForm] = useState<FormState>(emptyForm);
  // Every signed-in user can read the roles list.
  const groups = useGroups(open && showRoles);
  // The workspaces I can open: only those can be given.
  const workspacesQ = useWorkspaceOptions(open && showWorkspacesField);
  const workspaceOptions = (workspacesQ.data ?? []).map((w) => ({ value: String(w.id), label: w.name }));
  const allWorkspaceIds = useMemo(() => (workspacesQ.data ?? []).map((w) => String(w.id)), [workspacesQ.data]);
  // With one workspace there is nothing to pick.
  const needsWorkspaces = showWorkspacesField && workspaceOptions.length > 1;
  const register = useRegisterUser();
  const update = useUpdateUser();
  const busy = register.isPending || update.isPending;
  // The server's reasons, under their fields (e.g. a role with rights I don't have).
  const errors = fieldErrorsOf(isEdit ? update.error : register.error);
  const resetRegister = register.reset;
  const resetUpdate = update.reset;

  useEffect(() => {
    if (open) {
      setForm(user ? toForm(user) : emptyForm);
      resetRegister();
      resetUpdate();
    }
  }, [open, user, resetRegister, resetUpdate]);

  // A new login can open every workspace I can open; untick any.
  useEffect(() => {
    if (open && !user && allWorkspaceIds.length > 0) {
      setForm((f) => (f.workspaces.length > 0 ? f : { ...f, workspaces: allWorkspaceIds }));
    }
  }, [open, user, allWorkspaceIds]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function buildCommon() {
    return {
      phone: form.phone || undefined,
      designation: form.designation || undefined,
      daily_call_target_min: form.daily_call_target_min
        ? Number(form.daily_call_target_min)
        : undefined,
      monthly_enrollment_target: form.monthly_enrollment_target || undefined,
      shift_start: form.shift_start ? `${form.shift_start}:00` : undefined,
      shift_end: form.shift_end ? `${form.shift_end}:00` : undefined,
      custom_weekly_offs: form.custom_weekly_offs,
      work_sun: form.work_sun,
      work_mon: form.work_mon,
      work_tue: form.work_tue,
      work_wed: form.work_wed,
      work_thu: form.work_thu,
      work_fri: form.work_fri,
      work_sat: form.work_sat,
      exclude_from_calls: form.exclude_from_calls,
      exclude_from_enrollment: form.exclude_from_enrollment,
    };
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (needsWorkspaces && form.workspaces.length === 0) {
      toast.error("Pick a workspace.");
      return;
    }
    // Send only what is shown: a hidden field left in would wipe it.
    const workspaces = needsWorkspaces ? { workspaces: form.workspaces.map(Number) } : {};
    const roles = showRoles ? { groups: form.groups.map(Number) } : {};
    if (isEdit) {
      update.mutate(
        {
          id: user.id,
          payload: {
            name: form.name,
            ...roles,
            ...workspaces,
            ...(showActive ? { is_active: form.is_active } : {}),
            ...buildCommon(),
          },
        },
        { onSuccess: () => onOpenChange(false) },
      );
    } else {
      const payload: RegisterPayload = {
        name: form.name,
        email: form.email,
        ...buildCommon(),
        ...roles,
        ...workspaces,
      };
      register.mutate(payload, { onSuccess: () => onOpenChange(false) });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${user.name}` : "Add user"}</DialogTitle>
          <DialogDescription className="sr-only">User details</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="uf-name" required>Name</Label>
              <Input
                id="uf-name"
                required
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-email" required>Email</Label>
              <Input
                id="uf-email"
                type="email"
                required
                disabled={isEdit}
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
              />
              {isEdit && (
                <p className="text-muted-foreground text-xs">
                  To change the sign-in email, use Change email in the user&apos;s menu.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-phone">Phone</Label>
              <Input
                id="uf-phone"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-designation">Designation</Label>
              <Input
                id="uf-designation"
                placeholder="Sales Executive"
                value={form.designation}
                onChange={(e) => set("designation", e.target.value)}
              />
            </div>
            {showRoles && (
              <div className="space-y-2">
                <Label>Roles</Label>
                <MultiCombobox
                  values={form.groups}
                  onChange={(v) => set("groups", v)}
                  options={(groups.data?.results ?? []).map((g) => ({ value: String(g.id), label: g.name }))}
                  loading={groups.isLoading}
                  placeholder="No role"
                  searchPlaceholder="Search roles…"
                  emptyText="No roles found."
                />
                {errors.groups && <p className="text-destructive text-xs">{errors.groups}</p>}
              </div>
            )}
            {needsWorkspaces && (
              <div className="space-y-2">
                <Label required>Workspaces</Label>
                <MultiCombobox
                  values={form.workspaces}
                  onChange={(v) => set("workspaces", v)}
                  options={workspaceOptions}
                  loading={workspacesQ.isLoading}
                  placeholder="Select workspaces"
                  searchPlaceholder="Search workspaces…"
                  emptyText="No workspaces found."
                />
                {errors.workspaces && <p className="text-destructive text-xs">{errors.workspaces}</p>}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="uf-target">Daily call target (min)</Label>
              <Input
                id="uf-target"
                type="number"
                min={0}
                placeholder="50"
                value={form.daily_call_target_min}
                onChange={(e) => set("daily_call_target_min", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-enroll">Monthly enrollment target (NPR)</Label>
              <Input
                id="uf-enroll"
                type="number"
                min={0}
                step="0.01"
                placeholder="500000.00"
                value={form.monthly_enrollment_target}
                onChange={(e) => set("monthly_enrollment_target", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-shift-start">Shift start</Label>
              <Input
                id="uf-shift-start"
                type="time"
                value={form.shift_start}
                onChange={(e) => set("shift_start", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="uf-shift-end">Shift end</Label>
              <Input
                id="uf-shift-end"
                type="time"
                value={form.shift_end}
                onChange={(e) => set("shift_end", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Working days</Label>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((d) => (
                <label key={d.key} className="flex items-center gap-1.5 text-sm">
                  <Checkbox
                    checked={form[d.key as WorkDayKey]}
                    onCheckedChange={(v) => set(d.key as WorkDayKey, v === true)}
                  />
                  {d.label}
                </label>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm">
              Custom weekly offs
              <Switch
                checked={form.custom_weekly_offs}
                onCheckedChange={(v) => set("custom_weekly_offs", v)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm">
              Exclude from calls
              <Switch
                checked={form.exclude_from_calls}
                onCheckedChange={(v) => set("exclude_from_calls", v)}
              />
            </label>
            <label className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm">
              Exclude from enrollment
              <Switch
                checked={form.exclude_from_enrollment}
                onCheckedChange={(v) => set("exclude_from_enrollment", v)}
              />
            </label>
            {showActive && (
              <div className="space-y-1">
                <label className="flex items-center justify-between gap-2 rounded-md border p-3 text-sm">
                  Active
                  <Switch checked={form.is_active} onCheckedChange={(v) => set("is_active", v)} />
                </label>
                {errors.is_active && <p className="text-destructive text-xs">{errors.is_active}</p>}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={busy}>
              {busy ? "Saving…" : isEdit ? "Save changes" : "Send invite"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
