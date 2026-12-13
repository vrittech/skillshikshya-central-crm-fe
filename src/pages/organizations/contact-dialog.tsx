import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSaveContact } from "@/hooks/use-b2b";
import { blockNonPhoneInput, cleanPhoneInput } from "@/lib/phone";
import type { ApiLeadContact, LeadContactInput } from "@/types/b2b";

const EMPTY: LeadContactInput = { name: "", designation: "", phone: "", email: "", no_email: false, notes: "" };
const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

/** Add a contact person to an organization, or edit one (`contact`). */
export function ContactDialog({
  leadId,
  open,
  contact,
  onClose,
}: {
  leadId: number;
  open: boolean;
  contact?: ApiLeadContact | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" aria-describedby={undefined}>
        {open && <ContactForm leadId={leadId} contact={contact ?? null} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function ContactForm({
  leadId,
  contact,
  onClose,
}: {
  leadId: number;
  contact: ApiLeadContact | null;
  onClose: () => void;
}) {
  const save = useSaveContact(leadId);
  const [form, setForm] = useState<LeadContactInput>(() =>
    contact
      ? {
          name: contact.name,
          designation: contact.designation,
          phone: contact.phone,
          email: contact.email,
          no_email: contact.no_email,
          notes: contact.notes,
        }
      : EMPTY,
  );
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const set = <K extends keyof LeadContactInput>(key: K, v: LeadContactInput[K]) => {
    setForm((f) => ({ ...f, [key]: v }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  function submit() {
    const e: typeof errors = {};
    if (!form.name.trim()) e.name = "Enter the name.";
    if (form.email.trim() && !isEmail(form.email)) e.email = "Enter a valid email.";
    setErrors(e);
    if (e.name || e.email) return;
    const body: LeadContactInput = {
      name: form.name.trim(),
      designation: form.designation.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      no_email: form.no_email,
      notes: form.notes.trim(),
    };
    save.mutate({ id: contact?.id, body }, { onSuccess: onClose });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{contact ? "Edit contact person" : "Add contact person"}</DialogTitle>
      </DialogHeader>
      <form
        id="contact-form"
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="contact-name" required>
            Name
          </Label>
          <Input
            id="contact-name"
            value={form.name}
            aria-invalid={!!errors.name}
            onChange={(e) => set("name", e.target.value)}
            autoFocus
          />
          {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="contact-designation">Designation</Label>
          <Input
            id="contact-designation"
            value={form.designation}
            onChange={(e) => set("designation", e.target.value)}
            placeholder="Principal"
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="contact-phone">Phone</Label>
          <Input
            id="contact-phone"
            value={form.phone}
            inputMode="tel"
            onBeforeInput={blockNonPhoneInput}
            onChange={(e) => set("phone", cleanPhoneInput(e.target.value))}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="contact-email">Email</Label>
          <Input
            id="contact-email"
            type="email"
            value={form.email}
            aria-invalid={!!errors.email}
            onChange={(e) => set("email", e.target.value)}
          />
          {errors.email && <p className="text-destructive text-xs">{errors.email}</p>}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
          <Checkbox checked={form.no_email} onCheckedChange={(on) => set("no_email", on === true)} />
          Don't email
        </label>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="contact-notes">Notes</Label>
          <Textarea id="contact-notes" rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="contact-form" variant="brand" loading={save.isPending} disabled={save.isPending}>
          {contact ? "Save" : "Add"}
        </Button>
      </DialogFooter>
    </>
  );
}
