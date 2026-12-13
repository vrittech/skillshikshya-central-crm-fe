import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useRole } from "@/context/role";
import { useAuth } from "@/context/auth";
import { useWorkspace } from "@/context/workspace";
import {
  campaignHooks,
  institutionHooks,
  learningModeHooks,
  paymentAccountHooks,
  priorityHooks,
  sourceHooks,
  statusHooks,
  tagHooks,
  useCampaigns,
  useInstitutions,
  useLeadPriorities,
  useLeadSources,
  useLeadStatuses,
  useLeadTags,
  useLearningModes,
  usePaymentAccounts,
} from "@/hooks/use-lead-config";
import { sectorHooks, useSectors } from "@/hooks/use-b2b";
import { cn } from "@/lib/utils";
import type { ApiLeadSource, ApiPaymentAccount } from "@/types/leads-api";
import { ActionsSettingsPanel } from "./actions-settings";
import { EmailSettingsPanel } from "./email-settings";
import { OrbitChatSettingsPanel } from "./orbitchat-settings";
import { PaymentAccountDeleteDialog } from "./payment-account-delete-dialog";
import { SourceDeleteDialog } from "./source-delete-dialog";
import { OrganisationSettingsPanel } from "./organisation-settings";
import { CertificateSettingsPanel } from "./certificate-settings";
import { LeadExportSettingsPanel } from "./lead-export-settings";
import { StorageSettingsPanel } from "./storage-settings";
import { FonepaySettingsPanel } from "./fonepay-settings";
import { TidyCalSettingsPanel } from "./tidycal-settings";
import { WorkspacesSettingsPanel } from "./workspaces-settings";

type Section =
  | "sectors"
  | "sources"
  | "campaigns"
  | "statuses"
  | "actions"
  | "priorities"
  | "tags"
  | "learning_modes"
  | "institutions"
  | "payment_accounts"
  | "storage"
  | "email"
  | "tidycal"
  | "fonepay"
  | "orbitchat"
  | "workspaces"
  | "organisation"
  | "lead-exports"
  | "certificate";

const SECTIONS: { key: Section; label: string }[] = [
  { key: "sectors", label: "Sectors" },
  { key: "sources", label: "Lead sources" },
  { key: "campaigns", label: "Campaigns" },
  { key: "statuses", label: "Statuses" },
  { key: "actions", label: "Actions" },
  { key: "priorities", label: "Priorities" },
  { key: "tags", label: "Tags" },
  { key: "learning_modes", label: "Learning modes" },
  { key: "institutions", label: "Institutions" },
  { key: "payment_accounts", label: "Payment accounts" },
  { key: "storage", label: "Cloud storage" },
  { key: "email", label: "Email" },
  { key: "tidycal", label: "TidyCal" },
  { key: "fonepay", label: "Fonepay" },
  { key: "orbitchat", label: "Orbit chat" },
  { key: "workspaces", label: "Workspaces" },
  { key: "organisation", label: "Organisation" },
  { key: "lead-exports", label: "Lead exports" },
  { key: "certificate", label: "Certificate" },
];

/** B2B has Sectors and calls statuses Stages; it has no learning modes or institutions. */
const B2B_HIDDEN: Section[] = ["learning_modes", "institutions"];
function sectionsFor(isB2B: boolean): { key: Section; label: string }[] {
  if (!isB2B) return SECTIONS.filter((s) => s.key !== "sectors");
  return SECTIONS.filter((s) => !B2B_HIDDEN.includes(s.key)).map((s) =>
    s.key === "statuses" ? { ...s, label: "Stages" } : s,
  );
}

/* ------------------------------------------------------------ field schema */

type FieldType = "text" | "color" | "number" | "bool";
interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  /** Sent as null when left blank (unique fields that allow empty). */
  nullable?: boolean;
  default?: unknown;
}

interface EntityConfig {
  label: string;
  hasColor?: boolean;
  fields: FieldDef[];
  hooks: {
    useCreate: () => { mutate: (p: never, o?: { onSuccess?: () => void }) => void };
    useUpdate: () => { mutate: (p: never, o?: { onSuccess?: () => void }) => void };
    useRemove: () => { mutate: (id: number, o?: { onSuccess?: () => void }) => void };
  };
}

const ENTITY: Partial<Record<Section, EntityConfig>> = {
  sectors: {
    label: "Sector",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "position", label: "Sort order", type: "number", default: 0 },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: sectorHooks as never,
  },
  sources: {
    label: "Source",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "description", label: "Description", type: "text" },
      { key: "is_active", label: "Active", type: "bool", default: true },
      {
        key: "is_protected",
        label: "Protected (cannot be deleted)",
        type: "bool",
        default: false,
      },
    ],
    hooks: sourceHooks as never,
  },
  campaigns: {
    label: "Campaign",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: campaignHooks as never,
  },
  statuses: {
    label: "Status",
    hasColor: true,
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "color", label: "Color", type: "color", required: true, default: "#2563eb" },
      { key: "sort_order", label: "Sort order", type: "number", default: 0 },
      { key: "is_final", label: "Final (terminal)", type: "bool", default: false },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: statusHooks as never,
  },
  priorities: {
    label: "Priority",
    hasColor: true,
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "color", label: "Color", type: "color", required: true, default: "#f59e0b" },
      { key: "sort_order", label: "Sort order", type: "number", default: 0 },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: priorityHooks as never,
  },
  tags: {
    label: "Tag",
    hasColor: true,
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "color", label: "Color", type: "color", required: true, default: "#64748b" },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: tagHooks as never,
  },
  learning_modes: {
    label: "Learning mode",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "code", label: "Code", type: "text", nullable: true },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: learningModeHooks as never,
  },
  institutions: {
    label: "Institution",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "code", label: "Code", type: "text", nullable: true },
      { key: "address", label: "Address", type: "text" },
      { key: "phone", label: "Phone", type: "text" },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: institutionHooks as never,
  },
  payment_accounts: {
    label: "Account",
    fields: [
      { key: "name", label: "Name", type: "text", required: true },
      { key: "is_active", label: "Active", type: "bool", default: true },
    ],
    hooks: paymentAccountHooks as never,
  },
};

interface Row {
  id: number;
  name: string;
  color?: string;
  is_active?: boolean;
  [k: string]: unknown;
}

/* ------------------------------------------------------------------ dialog */

function EditorDialog({
  open,
  onClose,
  section,
  row,
}: {
  open: boolean;
  onClose: () => void;
  section: Section;
  row: Row | null;
}) {
  const cfg = ENTITY[section];
  const create = cfg?.hooks.useCreate();
  const update = cfg?.hooks.useUpdate();
  const [values, setValues] = useState<Record<string, unknown>>({});

  // Fill in the defaults, or the row being edited, each time the dialog opens.
  useEffect(() => {
    if (!open || !cfg) return;
    const v: Record<string, unknown> = {};
    for (const f of cfg.fields) v[f.key] = row ? (row[f.key] ?? f.default ?? "") : (f.default ?? "");
    setValues(v);
  }, [open, cfg, row]);

  if (!cfg) return null;

  function submit() {
    for (const f of cfg!.fields) {
      if (f.required && !String(values[f.key] ?? "").trim()) {
        toast.error(`${f.label} is required.`);
        return;
      }
    }
    const payload = { ...values };
    for (const f of cfg!.fields) {
      if (f.nullable && !String(payload[f.key] ?? "").trim()) payload[f.key] = null;
    }
    const onSuccess = () => onClose();
    if (row) update?.mutate({ id: row.id, payload } as never, { onSuccess });
    else create?.mutate(payload as never, { onSuccess });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {row ? "Edit" : "New"} {cfg.label}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          {cfg.fields.map((f) => (
            <div key={f.key} className="grid gap-2">
              <Label required={f.required}>
                {f.label}
                {/* Only a couple of these fields must be filled, so say which may be skipped. */}
                {!f.required && f.type !== "bool" && (
                  <span className="text-muted-foreground text-[11px] font-normal">Optional</span>
                )}
              </Label>
              {f.type === "bool" ? (
                <Switch
                  checked={Boolean(values[f.key])}
                  onCheckedChange={(c) => setValues((v) => ({ ...v, [f.key]: c }))}
                />
              ) : f.type === "color" ? (
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={String(values[f.key] ?? "#000000")}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    className="size-9 cursor-pointer rounded-md border"
                  />
                  <Input
                    value={String(values[f.key] ?? "")}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                    className="font-mono"
                  />
                </div>
              ) : (
                <Input
                  type={f.type === "number" ? "number" : "text"}
                  value={String(values[f.key] ?? "")}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value,
                    }))
                  }
                />
              )}
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" onClick={submit}>
            {row ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------- page */

function RowItem({
  row,
  meta,
  onEdit,
  onDelete,
  canManage,
  locked,
}: {
  row: Row;
  meta?: string;
  onEdit?: () => void;
  onDelete?: () => void;
  canManage: boolean;
  /** Backend-protected rows (e.g. protected lead sources) — delete is hidden. */
  locked?: boolean;
}) {
  const deletable = canManage && onDelete && !locked;
  return (
    <div className="bg-surface-container-low flex items-center justify-between gap-4 rounded-lg border p-3">
      <div className="flex min-w-0 items-center gap-2">
        {row.color && <span className="size-3 shrink-0 rounded-full" style={{ background: row.color }} />}
        <div className="min-w-0">
          <p className="text-sm font-semibold">{row.name}</p>
          {meta && <p className="text-muted-foreground text-xs">{meta}</p>}
        </div>
      </div>
      <div className="flex items-center gap-1">
        {locked && (
          <span className="bg-amber-500/10 text-amber-700 flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold">
            <Lock className="size-3" /> Protected
          </span>
        )}
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-semibold",
            row.is_active === false
              ? "bg-muted text-muted-foreground"
              : "bg-emerald-500/10 text-emerald-700",
          )}
        >
          {row.is_active === false ? "Inactive" : "Active"}
        </span>
        {canManage && onEdit && (
          <Button size="icon" variant="ghost" className="size-8" onClick={onEdit}>
            <Pencil className="size-4" />
          </Button>
        )}
        {deletable && (
          <Button size="icon" variant="ghost" className="size-8" onClick={onDelete}>
            <Trash2 className="text-destructive size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  // ?section=tidycal opens that section (the Online counseling page links here).
  const [searchParams] = useSearchParams();
  const asked = searchParams.get("section");
  // Cloud storage, Workspaces and Organisation are shared; every other section is the open workspace's own.
  const { workspace, workspaces, isB2B } = useWorkspace();
  const sections = sectionsFor(isB2B);
  const [section, setSection] = useState<Section>(
    sections.some((s) => s.key === asked) ? (asked as Section) : sections[0].key,
  );
  const { can } = useRole();
  const canManage = can("settings.view");

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);

  const sourcesQ = useLeadSources();
  const campaignsQ = useCampaigns();
  const statusesQ = useLeadStatuses();
  const prioritiesQ = useLeadPriorities();
  const tagsQ = useLeadTags();
  const learningModesQ = useLearningModes();
  const institutionsQ = useInstitutions();
  const paymentAccountsQ = usePaymentAccounts();
  const sectorsQ = useSectors(isB2B);

  // Call every remove hook unconditionally (rules of hooks), then select one.
  const removeSource = sourceHooks.useRemove();
  const removeCampaign = campaignHooks.useRemove();
  const removeStatus = statusHooks.useRemove();
  const removePriority = priorityHooks.useRemove();
  const removeTag = tagHooks.useRemove();
  const removeLearningMode = learningModeHooks.useRemove();
  const removeInstitution = institutionHooks.useRemove();
  const removePaymentAccount = paymentAccountHooks.useRemove();
  const removeSector = sectorHooks.useRemove();
  const REMOVE_BY_SECTION: Partial<Record<Section, typeof removeSource>> = {
    sources: removeSource,
    campaigns: removeCampaign,
    statuses: removeStatus,
    priorities: removePriority,
    tags: removeTag,
    learning_modes: removeLearningMode,
    institutions: removeInstitution,
    payment_accounts: removePaymentAccount,
    sectors: removeSector,
  };
  const removeHook = REMOVE_BY_SECTION[section] ?? removeSource;

  const heading = (sections.find((s) => s.key === section) ?? sections[0]).label;

  function liveRows(): Row[] {
    switch (section) {
      case "sources":
        return (sourcesQ.data?.results ?? []) as unknown as Row[];
      case "campaigns":
        return (campaignsQ.data?.results ?? []) as unknown as Row[];
      case "statuses":
        return (statusesQ.data?.results ?? []) as unknown as Row[];
      case "priorities":
        return (prioritiesQ.data?.results ?? []) as unknown as Row[];
      case "tags":
        return (tagsQ.data?.results ?? []) as unknown as Row[];
      case "learning_modes":
        return (learningModesQ.data?.results ?? []) as unknown as Row[];
      case "institutions":
        return (institutionsQ.data?.results ?? []) as unknown as Row[];
      case "payment_accounts":
        return (paymentAccountsQ.data?.results ?? []) as unknown as Row[];
      case "sectors":
        return (sectorsQ.data?.results ?? []) as unknown as Row[];
      default:
        return [];
    }
  }

  // Cloud storage, Email, TidyCal, Fonepay, Orbit chat, Workspaces and Organisation have their own panels, not the list + editor.
  const isSystem =
    section === "storage" ||
    section === "email" ||
    section === "tidycal" ||
    section === "fonepay" ||
    section === "orbitchat" ||
    section === "workspaces" ||
    section === "organisation" ||
    section === "lead-exports" ||
    section === "certificate";
  const { user } = useAuth();
  const canManageIntegrations = !!user?.is_staff;
  const shared =
    section === "storage" || section === "workspaces" || section === "organisation" || section === "certificate";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Settings</h1>
            {workspaces.length > 1 && (
              <Badge variant={shared ? "outline" : "brand"}>{shared ? "All workspaces" : workspace?.name}</Badge>
            )}
          </div>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            Configure the CRM vocabulary — sources, campaigns, statuses, priorities, tags,
            learning modes, institutions and payment accounts.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="h-fit p-2">
          <div className="grid gap-1">
            {sections.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSection(s.key)}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                  section === s.key
                    ? "bg-brand-fixed-dim/20 text-brand-container"
                    : "text-muted-foreground hover:bg-accent",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Card>

        {section === "actions" ? (
          <ActionsSettingsPanel canManage={canManage} />
        ) : isSystem ? (
          canManageIntegrations ? (
            section === "storage" ? (
              <StorageSettingsPanel />
            ) : section === "organisation" ? (
              <OrganisationSettingsPanel />
            ) : section === "lead-exports" ? (
              <LeadExportSettingsPanel />
            ) : section === "certificate" ? (
              <CertificateSettingsPanel />
            ) : section === "workspaces" ? (
              <WorkspacesSettingsPanel />
            ) : section === "tidycal" ? (
              <TidyCalSettingsPanel />
            ) : section === "fonepay" ? (
              <FonepaySettingsPanel />
            ) : section === "orbitchat" ? (
              <OrbitChatSettingsPanel />
            ) : (
              <EmailSettingsPanel />
            )
          ) : (
            <Card>
              <CardContent className="text-muted-foreground py-10 text-center text-sm">
                Only administrators can manage this.
              </CardContent>
            </Card>
          )
        ) : (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">{heading}</CardTitle>
              </div>
              {canManage && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditing(null);
                    setEditorOpen(true);
                  }}
                >
                  <Plus /> New
                </Button>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {liveRows().length > 0 ? (
                  liveRows().map((r) => (
                    <RowItem
                      key={r.id}
                      row={r}
                      canManage={canManage}
                      locked={r.is_protected === true}
                      meta={
                        section === "sectors"
                          ? `${Number(r.lead_count ?? 0)} organization${Number(r.lead_count ?? 0) === 1 ? "" : "s"}`
                          : undefined
                      }
                      onEdit={() => {
                        setEditing(r);
                        setEditorOpen(true);
                      }}
                      onDelete={() => setDeleting(r)}
                    />
                  ))
                ) : (
                  <p className="text-muted-foreground py-8 text-center text-sm">
                    No {heading.toLowerCase()} yet.
                  </p>
                )}
            </CardContent>
          </Card>
        )}
      </div>

      {!isSystem && section !== "actions" && (
        <EditorDialog
          open={editorOpen}
          onClose={() => {
            setEditorOpen(false);
            setEditing(null);
          }}
          section={section}
          row={editing}
        />
      )}

      {/* Lead sources can be held by leads, so deleting one offers to move them first. */}
      <SourceDeleteDialog
        source={section === "sources" && deleting ? (deleting as unknown as ApiLeadSource) : null}
        sources={(sourcesQ.data?.results ?? []) as ApiLeadSource[]}
        onClose={() => setDeleting(null)}
      />

      {/* A payment account can be held by payments, so deleting one moves them first. */}
      <PaymentAccountDeleteDialog
        account={section === "payment_accounts" && deleting ? (deleting as unknown as ApiPaymentAccount) : null}
        accounts={(paymentAccountsQ.data?.results ?? []) as ApiPaymentAccount[]}
        onClose={() => setDeleting(null)}
      />

      <AlertDialog
        open={deleting != null && section !== "sources" && section !== "payment_accounts"}
        onOpenChange={(o) => !o && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{deleting?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the {heading.toLowerCase().replace(/s$/, "")} from the CRM configuration.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleting) removeHook.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
