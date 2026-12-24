import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import {
  otjBatchesService,
  otjMembersService,
  otjPartnersService,
  otjPaymentsService,
} from "@/services/otj.service";
import type {
  OtjAddManyBody,
  OtjAddMemberBody,
  OtjAssignBody,
  OtjAssignManyBody,
  OtjBulkSkipped,
  OtjBatchListParams,
  OtjBatchPayload,
  OtjMemberListParams,
  OtjPartnerListParams,
  OtjPartnerPayload,
  OtjPaymentListParams,
  OtjRecordPaymentBody,
} from "@/types/otj";

/** Everything OTJ: partners, batches, members and payments change each other's totals. */
function useInvalidateOtj() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["otj"] });
  };
}

/** A member's course seat or lead changed: the lead, student and batch pages too. */
function useInvalidateSeats() {
  const qc = useQueryClient();
  return () => {
    for (const key of ["otj", "lead", "leads", "enrollments", "course-batches", "students", "student"]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };
}

/* ---------------------------------------------------------------- partners */

export function useOtjPartners(params: OtjPartnerListParams = {}, enabled = true) {
  return useQuery({
    queryKey: ["otj", "partners", params],
    queryFn: () => otjPartnersService.list({ page_size: 100, ...params }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useOtjPartner(id: number | null) {
  return useQuery({
    queryKey: ["otj", "partner", id],
    queryFn: () => otjPartnersService.get(id as number),
    enabled: id != null,
  });
}

export function useSaveOtjPartner() {
  const invalidate = useInvalidateOtj();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: OtjPartnerPayload }) =>
      id != null ? otjPartnersService.update(id, payload) : otjPartnersService.create(payload),
    onSuccess: (partner, vars) => {
      toast.success(vars.id != null ? `${partner.name} saved` : `${partner.name} added`);
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the partner")),
  });
}

/** Switch a partner on or off. A switched-off partner takes no new OTJ batches. */
export function useSwitchOtjPartner() {
  const invalidate = useInvalidateOtj();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      otjPartnersService.update(id, { is_active: active }),
    onSuccess: (partner) => {
      toast.success(partner.is_active ? `${partner.name} switched on` : `${partner.name} switched off`);
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not switch the partner")),
  });
}

/** Errors are left to the caller: a refusal offers Switch off instead. */
export function useDeleteOtjPartner() {
  const invalidate = useInvalidateOtj();
  return useMutation({
    mutationFn: (id: number) => otjPartnersService.remove(id),
    onSuccess: () => {
      toast.success("Partner deleted");
      invalidate();
    },
  });
}

/* ----------------------------------------------------------------- batches */

export function useOtjBatches(params: OtjBatchListParams = {}, enabled = true) {
  return useQuery({
    queryKey: ["otj", "batches", params],
    queryFn: () => otjBatchesService.list({ page_size: 100, ...params }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useOtjBatch(id: number | null) {
  return useQuery({
    queryKey: ["otj", "batch", id],
    queryFn: () => otjBatchesService.get(id as number),
    enabled: id != null,
  });
}

export function useSaveOtjBatch() {
  const invalidate = useInvalidateOtj();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: number; payload: OtjBatchPayload }) =>
      id != null ? otjBatchesService.update(id, payload) : otjBatchesService.create(payload),
    onSuccess: (batch, vars) => {
      toast.success(vars.id != null ? `${batch.name} saved` : `${batch.name} added`);
      invalidate();
      // Completing or reopening puts its members on Ledger or takes them off.
      if (vars.payload.status) void qc.invalidateQueries({ queryKey: ["leads", "ledger"] });
      if (vars.payload.status) void qc.invalidateQueries({ queryKey: ["leads", "ledger-options"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the OTJ batch")),
  });
}

export function useDeleteOtjBatch() {
  const invalidate = useInvalidateOtj();
  return useMutation({
    mutationFn: (id: number) => otjBatchesService.remove(id),
    onSuccess: () => {
      toast.success("OTJ batch deleted");
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the OTJ batch")),
  });
}

/* ----------------------------------------------------------------- members */

export function useOtjBatchMembers(batchId: number | null) {
  return useQuery({
    queryKey: ["otj", "members", "batch", batchId],
    queryFn: () => otjBatchesService.members(batchId as number),
    enabled: batchId != null,
  });
}

/** Members across batches (e.g. one partner's), up to 100. */
export function useOtjMembers(params: OtjMemberListParams, enabled = true) {
  return useQuery({
    queryKey: ["otj", "members", "list", params],
    queryFn: () => otjMembersService.list({ page_size: 100, ...params }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAddOtjMember(batchId: number) {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: (body: OtjAddMemberBody) => otjBatchesService.addMember(batchId, body),
    onSuccess: (member) => {
      toast.success(member.lead_was_made === false ? "Existing lead added" : `${member.name} added`);
      invalidate();
    },
  });
}

/** Errors are shown in the dialog, so the pasted text stays to fix. */
export function useAddManyOtjMembers(batchId: number) {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: (body: OtjAddManyBody) => otjBatchesService.addMany(batchId, body),
    onSuccess: (res) => {
      toast.success(
        `${res.added} ${res.added === 1 ? "student" : "students"} added`,
        res.added - res.new_leads > 0
          ? { description: `${res.added - res.new_leads} were existing leads` }
          : undefined,
      );
      invalidate();
    },
  });
}

export function useUpdateOtjMember() {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: { fee?: string; notes?: string } }) =>
      otjMembersService.update(id, payload),
    onSuccess: (member) => {
      toast.success(`${member.name} saved`);
      invalidate();
    },
  });
}

export function useRemoveOtjMember() {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: (id: number) => otjMembersService.remove(id),
    onSuccess: () => {
      toast.success("Removed from the OTJ batch");
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the student")),
  });
}

export function useAssignOtjMember() {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: OtjAssignBody }) => otjMembersService.assign(id, body),
    onSuccess: (member) => {
      const e = member.enrollment;
      toast.success(`${member.name} given a course`, {
        description: e ? [e.course_name, e.current_batch_name ?? "No batch yet"].join(" · ") : undefined,
      });
      invalidate();
    },
  });
}

export function useUnassignOtjMember() {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => otjMembersService.unassign(id, reason),
    onSuccess: (member) => {
      toast.success(`${member.name} taken out of the course`);
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not take them out of the course")),
  });
}

/** "2 assigned, 1 skipped (already in Python): Asha Rai". */
function bulkText(done: number, verb: string, skipped: OtjBulkSkipped[], why: string) {
  const head = `${done} ${verb}`;
  if (!skipped.length) return { title: head };
  return {
    title: `${head}, ${skipped.length} skipped (${why})`,
    description: skipped.map((s) => s.name).join(", "),
  };
}

/** Ticked members get a course. Errors are left to the caller, so the rows stay ticked. */
export function useAssignManyOtj(batchId: number) {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: ({ body }: { body: OtjAssignManyBody; courseName: string }) =>
      otjBatchesService.assignMany(batchId, body),
    onSuccess: (res, vars) => {
      const t = bulkText(res.assigned, "assigned", res.skipped, `already in ${vars.courseName}`);
      toast.success(t.title, t.description ? { description: t.description } : undefined);
      invalidate();
    },
  });
}

export function useUnassignManyOtj(batchId: number) {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: ({ members, reason }: { members: number[]; reason: string }) =>
      otjBatchesService.unassignMany(batchId, members, reason),
    onSuccess: (res) => {
      const t = bulkText(res.unassigned, "taken out of their course", res.skipped, "no course");
      toast.success(t.title, t.description ? { description: t.description } : undefined);
      invalidate();
    },
  });
}

export function useRemoveManyOtj(batchId: number) {
  const invalidate = useInvalidateSeats();
  return useMutation({
    mutationFn: (members: number[]) => otjBatchesService.removeMany(batchId, members),
    onSuccess: (res) => {
      toast.success(`${res.removed} ${res.removed === 1 ? "student" : "students"} removed from the OTJ batch`);
      invalidate();
    },
  });
}

/* ---------------------------------------------------------------- payments */

export function useOtjPayments(params: OtjPaymentListParams, enabled = true) {
  return useQuery({
    queryKey: ["otj", "payments", params],
    queryFn: () => otjPaymentsService.list({ page_size: 100, ordering: "-payment_date", ...params }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Errors are shown in the dialog. */
export function useRecordOtjPayment() {
  const invalidate = useInvalidateSeats();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: OtjRecordPaymentBody) => otjPaymentsService.record(body),
    onSuccess: (payment) => {
      toast.success(`Payment of NPR ${Number(payment.amount).toLocaleString("en-IN")} recorded`, {
        description: payment.partner_name,
      });
      invalidate();
      void qc.invalidateQueries({ queryKey: ["reports"] });
    },
  });
}

export function useVoidOtjPayment() {
  const invalidate = useInvalidateSeats();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => otjPaymentsService.void(id, reason),
    onSuccess: () => {
      toast.success("Payment voided");
      invalidate();
      void qc.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not void the payment")),
  });
}
