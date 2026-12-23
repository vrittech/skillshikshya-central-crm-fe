import { MoreHorizontal, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useRole } from "@/context/role";
import { useDeleteOtjPartner, useOtjPartners, useSaveOtjPartner, useSwitchOtjPartner } from "@/hooks/use-otj";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { OtjPartner, OtjPartnerKind, OtjPartnerPayload } from "@/types/otj";
import { KIND_LABEL, KIND_OPTIONS, npr } from "./format";
import { FieldError } from "./parts";

interface PartnerForm {
  name: string;
  kind: OtjPartnerKind;
  address: string;
  phone: string;
  email: string;
  contact_person: string;
  contact_phone: string;
  notes: string;
}

const EMPTY: PartnerForm = {
  name: "",
  kind: "college",
  address: "",
  phone: "",
  email: "",
  contact_person: "",
  contact_phone: "",
  notes: "",
};

function formOf(p: OtjPartner): PartnerForm {
  return {
    name: p.name,
    kind: p.kind,
    address: p.address ?? "",
    phone: p.phone ?? "",
    email: p.email ?? "",
    contact_person: p.contact_person ?? "",
    contact_phone: p.contact_phone ?? "",
    notes: p.notes ?? "",
  };
}

/** Add a partner, or edit one. Only the name is required. */
export function PartnerFormDialog({
  open,
  onClose,
  partner,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** null = a new partner. */
  partner: OtjPartner | null;
  onSaved?: (partner: OtjPartner) => void;
}) {
  const [form, setForm] = useState<PartnerForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useSaveOtjPartner();

  useEffect(() => {
    if (!open) return;
    setForm(partner ? formOf(partner) : EMPTY);
    setErrors({});
  }, [open, partner]);

  const set = <K extends keyof PartnerForm>(key: K, value: PartnerForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload: OtjPartnerPayload = {
      name: form.name.trim(),
      kind: form.kind,
      address: form.address.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      contact_person: form.contact_person.trim(),
      contact_phone: form.contact_phone.trim(),
      notes: form.notes.trim(),
    };
    save.mutate(
      { id: partner?.id, payload },
      {
        onSuccess: (saved) => {
          onSaved?.(saved);
          onClose();
        },
        onError: (err) => setErrors(fieldErrorsOf(err)),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{partner ? `Edit ${partner.name}` : "Add partner"}</DialogTitle>
          <DialogDescription>A college or company that sends OTJ students and pays for them.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="partner-name" required>
                Name
              </Label>
              <Input
                id="partner-name"
                required
                placeholder="Texas College"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
              <FieldError>{errors.name}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label>Kind</Label>
              <Select value={form.kind} onValueChange={(v) => set("kind", v as OtjPartnerKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {KIND_OPTIONS.map((k) => (
                    <SelectItem key={k.value} value={k.value}>
                      {k.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="partner-address">Address</Label>
              <Input
                id="partner-address"
                placeholder="Mitrapark, Kathmandu"
                value={form.address}
                onChange={(e) => set("address", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="partner-phone">Phone</Label>
              <Input id="partner-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              <FieldError>{errors.phone}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="partner-email">Email</Label>
              <Input
                id="partner-email"
                type="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
              />
              <FieldError>{errors.email}</FieldError>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="partner-contact">Contact person</Label>
              <Input
                id="partner-contact"
                value={form.contact_person}
                onChange={(e) => set("contact_person", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="partner-contact-phone">Contact phone</Label>
              <Input
                id="partner-contact-phone"
                value={form.contact_phone}
                onChange={(e) => set("contact_phone", e.target.value)}
              />
              <FieldError>{errors.contact_phone}</FieldError>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="partner-notes">Notes</Label>
              <Textarea id="partner-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={save.isPending} disabled={!form.name.trim() || save.isPending}>
              {partner ? "Save" : "Add partner"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Every partner, with add, edit, switch off and delete. */
export function PartnersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { can } = useRole();
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search.trim(), 300);
  const partnersQ = useOtjPartners({ search: debounced || undefined }, open);
  const partners = partnersQ.data?.results ?? [];
  const [editing, setEditing] = useState<OtjPartner | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<OtjPartner | null>(null);
  const [refused, setRefused] = useState<{ partner: OtjPartner; message: string } | null>(null);
  const remove = useDeleteOtjPartner();
  const switchOn = useSwitchOtjPartner();

  function confirmDelete() {
    if (!deleting) return;
    const partner = deleting;
    remove.mutate(partner.id, {
      onSuccess: () => setDeleting(null),
      onError: (err) => {
        setDeleting(null);
        setRefused({ partner, message: apiErrorMessage(err, "Could not delete the partner") });
      },
    });
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Partners</SheetTitle>
            <SheetDescription>Colleges and companies that send OTJ students.</SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-4">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
                <Input
                  placeholder="Search name, contact, phone, email"
                  className="pl-9"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              {can("otj.partners.add") && (
                <Button
                  variant="brand"
                  onClick={() => {
                    setEditing(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus /> Add
                </Button>
              )}
            </div>

            {partnersQ.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 w-full rounded-xl" />
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : partners.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center text-sm">
                {debounced ? "No partners match." : "No partners yet."}
              </p>
            ) : (
              <ul className="divide-y rounded-xl border">
                {partners.map((p) => (
                  <li key={p.id} className={cn("flex items-start justify-between gap-3 px-3 py-3", !p.is_active && "opacity-60")}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link to={`/otj/partners/${p.id}`} onClick={onClose} className="font-medium hover:underline">
                          {p.name}
                        </Link>
                        <Badge variant="outline">{KIND_LABEL[p.kind]}</Badge>
                        {!p.is_active && <Badge variant="secondary">Switched off</Badge>}
                      </div>
                      <p className="text-muted-foreground mt-0.5 truncate text-xs">
                        {[p.contact_person, p.contact_phone || p.phone, p.email].filter(Boolean).join(" · ") || "—"}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {p.batches_count} {p.batches_count === 1 ? "batch" : "batches"} · {p.totals.members}{" "}
                        {p.totals.members === 1 ? "student" : "students"} · due {npr(p.totals.due)}
                      </p>
                    </div>
                    {(can("otj.partners.edit") || can("otj.partners.delete")) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="size-8 shrink-0" aria-label={`More for ${p.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {can("otj.partners.edit") && (
                            <>
                              <DropdownMenuItem
                                onSelect={() => {
                                  setEditing(p);
                                  setFormOpen(true);
                                }}
                              >
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={switchOn.isPending}
                                onSelect={() => switchOn.mutate({ id: p.id, active: !p.is_active })}
                              >
                                {p.is_active ? "Switch off" : "Switch on"}
                              </DropdownMenuItem>
                            </>
                          )}
                          {can("otj.partners.delete") && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(p)}>
                                Delete
                              </DropdownMenuItem>
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>

      <PartnerFormDialog open={formOpen} onClose={() => setFormOpen(false)} partner={editing} />

      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>Only a partner with no OTJ batches can be deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <Button variant="destructive" loading={remove.isPending} onClick={confirmDelete}>
              Delete
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={refused != null} onOpenChange={(o) => !o && setRefused(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{refused?.partner.name} stays</AlertDialogTitle>
            <AlertDialogDescription>{refused?.message}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            {refused?.partner.is_active && can("otj.partners.edit") && (
              <Button
                variant="brand"
                loading={switchOn.isPending}
                onClick={() =>
                  refused &&
                  switchOn.mutate({ id: refused.partner.id, active: false }, { onSuccess: () => setRefused(null) })
                }
              >
                Switch off
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
