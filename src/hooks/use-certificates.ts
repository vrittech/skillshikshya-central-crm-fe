import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { certificatesService } from "@/services/certificates.service";
import type { CertificateListParams, CertificateSettingsForm, GiveCertificatesOptions } from "@/types/certificates";

export function useCertificates(params: CertificateListParams, enabled = true) {
  return useQuery({
    queryKey: ["certificates", params],
    queryFn: () => certificatesService.list({ page_size: 200, ...params }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function refreshAfterChange(qc: ReturnType<typeof useQueryClient>) {
  for (const key of ["certificates", "lead", "enrollments"]) void qc.invalidateQueries({ queryKey: [key] });
}

/** Give certificates to students sitting in a batch: saved only, or saved and emailed. */
export function useGiveCertificates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      courseBatch,
      enrollments,
      ...options
    }: {
      courseBatch: number;
      enrollments: number[];
    } & GiveCertificatesOptions) => certificatesService.give(courseBatch, enrollments, options),
    onSuccess: (data, vars) => {
      const n = data.given.length;
      const what = n === 1 ? "1 certificate" : `${n} certificates`;
      toast.success(vars.send ? `${what} saved and sent` : `${what} saved`, {
        description: data.had ? `${data.had} already had one` : undefined,
      });
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not give the certificates")),
  });
}

/** Delete a certificate for good. */
export function useDeleteCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => certificatesService.remove(id),
    onSuccess: () => {
      toast.success("Certificate deleted");
      refreshAfterChange(qc);
      void qc.invalidateQueries({ queryKey: ["course-batches"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the certificate")),
  });
}

export function useCancelCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => certificatesService.cancel(id, reason),
    onSuccess: () => {
      toast.success("Certificate cancelled");
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not cancel the certificate")),
  });
}

export function useSendCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => certificatesService.send(id),
    onSuccess: (data) => {
      toast.success("Certificate sent", { description: data.to });
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the certificate")),
  });
}

export function usePrintCertificate() {
  return useMutation({
    mutationFn: (id: number) => certificatesService.printPdf(id),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not print the certificate")),
  });
}

export function useOpenCertificate() {
  return useMutation({
    mutationFn: (id: number) => certificatesService.openPdf(id),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not open the certificate")),
  });
}

/** Mark a shift complete, or reopen it. */
export function useShiftCompletion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      batchId,
      shiftId,
      action,
      reason,
    }: {
      batchId: number;
      shiftId: number;
      action: "complete" | "reopen";
      reason: string;
    }) =>
      action === "complete"
        ? certificatesService.completeShift(batchId, shiftId, reason)
        : certificatesService.reopenShift(batchId, shiftId, reason),
    onSuccess: (_data, vars) => {
      toast.success(vars.action === "complete" ? "Shift completed" : "Shift reopened");
      for (const key of ["course-batches", "certificates", "lead", "enrollments", "teams"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change the shift")),
  });
}

const SETTINGS_KEY = ["settings", "certificate"];

export function useCertificateSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => certificatesService.getSettings(),
  });
}

export function useSaveCertificateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: CertificateSettingsForm) => certificatesService.saveSettings(form),
    onSuccess: (data) => {
      qc.setQueryData(SETTINGS_KEY, data);
      toast.success("Certificate settings saved");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't save the settings")),
  });
}
