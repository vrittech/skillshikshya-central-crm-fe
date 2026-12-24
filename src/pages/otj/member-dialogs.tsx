import { useEffect, useMemo, useState } from "react";
import { Chip } from "@/components/chips";
import { ShiftChips } from "@/components/shift-chips";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCourseBatches } from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useLeadOptions } from "@/hooks/use-lead-options";
import {
  useAddManyOtjMembers,
  useAddOtjMember,
  useAssignManyOtj,
  useAssignOtjMember,
  useUpdateOtjMember,
} from "@/hooks/use-otj";
import { apiErrorMessage } from "@/lib/api";
import { needsShift } from "@/lib/shifts";
import { batchOption, takesNoOne } from "@/lib/seats";
import type { OtjAddManyRow, OtjBatch, OtjMember } from "@/types/otj";
import { npr } from "./format";
import { FieldError, ServerError } from "./parts";

const NO_COURSE = "none";

/** The course picker for new OTJ students: it becomes their lead's main course. */
function CourseSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const coursesQ = useCourses(1, 100, "");
  const courses = coursesQ.data?.results ?? [];
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="min-w-0 [&>span]:truncate">
        <SelectValue placeholder="Select course" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_COURSE}>No course yet</SelectItem>
        {courses.map((c) => (
          <SelectItem key={c.id} value={String(c.id)}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function feeErrorOf(fee: string) {
  return fee && Number(fee) < 0 ? "Can't be below 0" : null;
}

/** Add one student to an OTJ batch: a new person, or a lead already in the CRM. */
export function AddOtjMemberDialog({
  open,
  onClose,
  batch,
}: {
  open: boolean;
  onClose: () => void;
  batch: OtjBatch;
}) {
  const [mode, setMode] = useState<"new" | "lead">("new");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [course, setCourse] = useState(NO_COURSE);
  const [fee, setFee] = useState("");
  const [lead, setLead] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const leadOptions = useLeadOptions(mode === "lead" ? leadSearch : "");
  const [serverError, setServerError] = useState<string | null>(null);
  const add = useAddOtjMember(batch.id);

  useEffect(() => {
    if (!open) return;
    setMode("new");
    setFullName("");
    setPhone("");
    setEmail("");
    setCourse(NO_COURSE);
    setFee("");
    setLead("");
    setServerError(null);
  }, [open]);

  const feeError = feeErrorOf(fee);
  const valid =
    !feeError && (mode === "lead" ? !!lead : !!fullName.trim() && !!phone.trim());

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setServerError(null);
    const feePart = fee ? { fee: String(Number(fee)) } : {};
    add.mutate(
      mode === "lead"
        ? { lead: Number(lead), ...feePart }
        : {
            full_name: fullName.trim(),
            phone: phone.trim(),
            email: email.trim(),
            course: course === NO_COURSE ? null : Number(course),
            ...feePart,
          },
      {
        onSuccess: onClose,
        onError: (err) => setServerError(apiErrorMessage(err, "Could not add the student")),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add student</DialogTitle>
          <DialogDescription>
            {batch.partner_name} · {batch.name}. They join as an OTJ lead; the partner pays.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="flex gap-1.5" role="group" aria-label="Who">
            <Chip active={mode === "new"} onClick={() => setMode("new")}>
              New person
            </Chip>
            <Chip active={mode === "lead"} onClick={() => setMode("lead")}>
              Existing lead
            </Chip>
          </div>

          {mode === "lead" ? (
            <div className="grid gap-2">
              <Label required>Lead</Label>
              <Combobox
                value={lead}
                onChange={setLead}
                onSearchChange={setLeadSearch}
                options={leadOptions.options}
                loading={leadOptions.isLoading && !!leadSearch}
                placeholder="Search leads by name or phone…"
                searchPlaceholder="Type to search…"
                emptyText="No leads match."
              />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2 sm:col-span-2">
                <Label htmlFor="otj-add-name" required>
                  Full name
                </Label>
                <Input id="otj-add-name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="otj-add-phone" required>
                  Phone
                </Label>
                <Input
                  id="otj-add-phone"
                  inputMode="tel"
                  placeholder="98XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="otj-add-email">Email</Label>
                <Input id="otj-add-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="grid min-w-0 gap-2 sm:col-span-2">
                <Label>Course</Label>
                <CourseSelect value={course} onChange={setCourse} />
              </div>
              <p className="text-muted-foreground text-xs sm:col-span-2">
                A lead with this phone already in the CRM is added instead of a new one.
              </p>
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="otj-add-fee">Fee (NPR)</Label>
            <Input
              id="otj-add-fee"
              type="number"
              inputMode="decimal"
              min={0}
              placeholder={String(Number(batch.fee_per_student))}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">Left blank: the batch fee, {npr(batch.fee_per_student)}.</p>
            <FieldError>{feeError}</FieldError>
          </div>

          <ServerError>{serverError}</ServerError>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={add.isPending} disabled={!valid || add.isPending}>
              Add student
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** One student per line: "name, phone, email" (email optional). Tabs work too. */
function parseRows(text: string): OtjAddManyRow[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [full_name = "", phone = "", email = ""] = line.split(/\s*[,\t;]\s*/);
      return { full_name: full_name.trim(), phone: phone.trim(), ...(email.trim() ? { email: email.trim() } : {}) };
    });
}

/** Paste a list of students. All or nothing: the server names the rows to fix. */
export function AddManyOtjMembersDialog({
  open,
  onClose,
  batch,
}: {
  open: boolean;
  onClose: () => void;
  batch: OtjBatch;
}) {
  const [text, setText] = useState("");
  const [course, setCourse] = useState(NO_COURSE);
  const [fee, setFee] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const addMany = useAddManyOtjMembers(batch.id);
  const rows = useMemo(() => parseRows(text), [text]);
  const incomplete = rows.filter((r) => !r.full_name || !r.phone).length;

  // The pasted text stays when the dialog closes on a refusal; a save clears it.
  useEffect(() => {
    if (open) setServerError(null);
  }, [open]);

  const feeError = feeErrorOf(fee);
  const valid = rows.length > 0 && !feeError;

  function submit() {
    if (!valid) return;
    setServerError(null);
    addMany.mutate(
      {
        rows,
        ...(fee ? { fee: String(Number(fee)) } : {}),
        course: course === NO_COURSE ? null : Number(course),
      },
      {
        onSuccess: () => {
          setText("");
          setFee("");
          setCourse(NO_COURSE);
          onClose();
        },
        onError: (err) => setServerError(apiErrorMessage(err, "Could not add the students")),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add many</DialogTitle>
          <DialogDescription>
            {batch.partner_name} · {batch.name}. Paste one student per line: name, phone, email.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="otj-many-rows" required>
              Students
            </Label>
            <Textarea
              id="otj-many-rows"
              rows={8}
              className="font-mono text-xs"
              placeholder={"Asha Rai, 9800000001, asha@example.com\nBikash KC, 9800000002"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              {rows.length} {rows.length === 1 ? "student" : "students"} found
              {incomplete > 0 ? ` · ${incomplete} without a name or phone` : ""}. A phone already in the CRM adds that
              lead.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid min-w-0 gap-2">
              <Label>Course</Label>
              <CourseSelect value={course} onChange={setCourse} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="otj-many-fee">Fee each (NPR)</Label>
              <Input
                id="otj-many-fee"
                type="number"
                inputMode="decimal"
                min={0}
                placeholder={String(Number(batch.fee_per_student))}
                value={fee}
                onChange={(e) => setFee(e.target.value)}
              />
              <FieldError>{feeError}</FieldError>
            </div>
          </div>
          <ServerError>{serverError}</ServerError>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" loading={addMany.isPending} disabled={!valid || addMany.isPending} onClick={submit}>
            Add {rows.length || ""} {rows.length === 1 ? "student" : "students"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Change a student's fee (not below what the partner paid) or notes. */
export function EditOtjMemberDialog({ member, onClose }: { member: OtjMember | null; onClose: () => void }) {
  const [fee, setFee] = useState("");
  const [notes, setNotes] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const update = useUpdateOtjMember();

  useEffect(() => {
    if (!member) return;
    setFee(String(Number(member.fee)));
    setNotes(member.notes ?? "");
    setServerError(null);
  }, [member]);

  const feeN = Number(fee || 0);
  const feeError = !fee
    ? "Enter a fee"
    : feeN < 0
      ? "Can't be below 0"
      : member && feeN < Number(member.paid)
        ? `The partner already paid ${npr(member.paid)}. The fee can't be less.`
        : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!member || feeError) return;
    setServerError(null);
    update.mutate(
      { id: member.id, payload: { fee: String(feeN), notes: notes.trim() } },
      {
        onSuccess: onClose,
        onError: (err) => setServerError(apiErrorMessage(err, "Could not save")),
      },
    );
  }

  return (
    <Dialog open={member != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit {member?.name}</DialogTitle>
          <DialogDescription>
            {member ? `Paid by partner ${npr(member.paid)} · due ${npr(member.due)}` : null}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="otj-member-fee" required>
              Fee (NPR)
            </Label>
            <Input
              id="otj-member-fee"
              type="number"
              inputMode="decimal"
              min={0}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <FieldError>{feeError}</FieldError>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="otj-member-notes">Notes</Label>
            <Textarea id="otj-member-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <ServerError>{serverError}</ServerError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={update.isPending} disabled={!!feeError || update.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const NO_BATCH = "none";

/**
 * Give a course, and optionally one of its batches ("No batch yet" by
 * default). One member (the row's Assign) or the ticked rows of an OTJ batch
 * (bulk: members already there are skipped by the server).
 */
export function AssignOtjMemberDialog({
  member,
  onClose,
}: {
  member: OtjMember | null;
  onClose: () => void;
}) {
  return <AssignCourseDialog members={member ? [member] : null} onClose={onClose} />;
}

/** Assign course to the ticked members of an OTJ batch. */
export function AssignManyOtjDialog({
  batch,
  members,
  onClose,
  onDone,
}: {
  batch: OtjBatch;
  members: OtjMember[] | null;
  onClose: () => void;
  /** After it worked: clear the ticks. */
  onDone: () => void;
}) {
  return <AssignCourseDialog members={members} batch={batch} onClose={onClose} onDone={onDone} />;
}

function AssignCourseDialog({
  members,
  batch: otjBatch,
  onClose,
  onDone,
}: {
  members: OtjMember[] | null;
  /** Given: bulk on this OTJ batch's ticked members. */
  batch?: OtjBatch;
  onClose: () => void;
  onDone?: () => void;
}) {
  const open = members != null && members.length > 0;
  const bulk = otjBatch != null;
  const single = !bulk && members?.length === 1 ? members[0] : null;
  const coursesQ = useCourses(1, 100, "");
  const courses = coursesQ.data?.results ?? [];
  const [course, setCourse] = useState("");
  const [batch, setBatch] = useState(NO_BATCH);
  const [shift, setShift] = useState("");
  const [reason, setReason] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const assign = useAssignOtjMember();
  const assignMany = useAssignManyOtj(otjBatch?.id ?? 0);
  const pending = assign.isPending || assignMany.isPending;
  const batchesQ = useCourseBatches(
    { course: course ? Number(course) : undefined, status: ["upcoming", "running"], is_active: true, page_size: 100 },
    open && !!course,
  );
  const current = single?.enrollment ?? null;
  const batches = (batchesQ.data?.results ?? []).filter((b) => b.id !== current?.current_batch);
  const picked = batch === NO_BATCH ? undefined : batches.find((b) => String(b.id) === batch);
  const shiftMissing = !!picked && needsShift(picked) && !shift;
  const courseName = courses.find((c) => String(c.id) === course)?.name ?? "the course";
  const membersKey = (members ?? []).map((m) => m.id).join(",");

  useEffect(() => {
    if (!open) return;
    setCourse(single?.enrollment ? String(single.enrollment.course) : "");
    setBatch(NO_BATCH);
    setShift("");
    setReason("");
    setServerError(null);
    // Reset when the dialog opens for other members (membersKey stands for members).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, membersKey]);

  const changesCourse = current != null && course !== "" && Number(course) !== current.course;
  // The server refuses the same course with no batch for one member ("already takes Python").
  const sameCourseNoBatch = current != null && Number(course) === current.course && !picked;
  const valid = !!course && !(picked && takesNoOne(picked)) && !shiftMissing && !sameCourseNoBatch;
  const inCourseAlready = bulk
    ? (members ?? []).filter((m) => m.enrollment && String(m.enrollment.course) === course).length
    : 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!members || !valid) return;
    setServerError(null);
    const body = {
      course: Number(course),
      course_batch: picked ? picked.id : null,
      ...(picked && shift ? { shift: Number(shift) } : {}),
      reason: reason.trim(),
    };
    const onError = (err: unknown) => setServerError(apiErrorMessage(err, "Could not give the course"));
    if (bulk) {
      assignMany.mutate(
        { body: { ...body, members: members.map((m) => m.id) }, courseName },
        {
          onSuccess: () => {
            onDone?.();
            onClose();
          },
          onError,
        },
      );
    } else if (single) {
      assign.mutate({ id: single.id, body }, { onSuccess: onClose, onError });
    }
  }

  const n = members?.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{bulk ? `Assign course to ${n} ${n === 1 ? "student" : "students"}` : "Assign course"}</DialogTitle>
          <DialogDescription>
            {single
              ? `${single.name}${
                  current
                    ? ` · now ${current.course_name} · ${current.current_batch_name ?? "No batch yet"}`
                    : " · no course yet"
                }`
              : `${otjBatch?.name ?? ""}. Students already in the course (and batch) are skipped.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid min-w-0 gap-2">
            <Label required>Course</Label>
            <Select
              value={course || undefined}
              onValueChange={(v) => {
                setCourse(v);
                setBatch(NO_BATCH);
                setShift("");
              }}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue placeholder={coursesQ.isLoading ? "Loading courses…" : "Select course"} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label>Batch</Label>
            <Select
              value={batch}
              onValueChange={(v) => {
                setBatch(v);
                setShift("");
              }}
              disabled={!course || batchesQ.isLoading}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue placeholder="No batch yet" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_BATCH}>No batch yet</SelectItem>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b)}>
                    {batchOption(b)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              Optional. Without a batch they get the course with no seat; give one later here or with Join batch.
            </p>
          </div>
          {picked && <ShiftChips batch={picked} value={shift} onChange={setShift} />}
          {sameCourseNoBatch && (
            <p className="text-muted-foreground text-xs">
              {single?.name} already takes {current?.course_name}. Pick a batch to seat or move them.
            </p>
          )}
          {changesCourse && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              This changes their course from {current?.course_name}. The partner keeps paying.
            </p>
          )}
          {bulk && inCourseAlready > 0 && (
            <p className="text-muted-foreground text-xs">
              {inCourseAlready} of them already take {courseName}
              {picked ? "; they move to this batch, or are skipped if already in it." : " and will be skipped."}
            </p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="otj-assign-reason">Reason</Label>
            <Textarea
              id="otj-assign-reason"
              rows={2}
              placeholder="Optional"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <ServerError>{serverError}</ServerError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" loading={pending} disabled={!valid || pending}>
              Assign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
