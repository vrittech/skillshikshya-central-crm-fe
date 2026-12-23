import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type { CourseBatch } from "@/types";
import type {
  Certificate,
  CertificateListParams,
  CertificateSettings,
  CertificateSettingsForm,
  GiveCertificatesOptions,
  GiveCertificatesResult,
} from "@/types/certificates";

async function pdfBlob(id: number) {
  const { data } = await api.get<Blob>(`/certificates/${id}/pdf/`, {
    responseType: "blob",
  });
  return data;
}

export const certificatesService = {
  async list(params: CertificateListParams) {
    const { data } = await api.get<Paginated<Certificate>>("/certificates/", {
      params,
    });
    return data;
  },

  /** Opens the PDF in a new tab; the tab opens first so the browser doesn't block it. */
  async openPdf(id: number) {
    const tab = window.open("", "_blank");
    try {
      const url = URL.createObjectURL(await pdfBlob(id));
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      throw e;
    }
  },

  /** Prints the PDF from a hidden frame, without leaving the page. */
  async printPdf(id: number) {
    const url = URL.createObjectURL(await pdfBlob(id));
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    frame.src = url;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    };
    document.body.appendChild(frame);
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120_000);
  },

  async send(id: number) {
    const { data } = await api.post<{
      detail: string;
      to: string;
      certificate: Certificate;
    }>(`/certificates/${id}/send/`, {});
    return data;
  },

  async give(courseBatch: number, enrollments: number[], { completedOn, earlyReason, send }: GiveCertificatesOptions) {
    const { data } = await api.post<GiveCertificatesResult>("/certificates/give/", {
      course_batch: courseBatch,
      enrollments,
      send,
      ...(completedOn ? { completed_on: completedOn } : {}),
      ...(earlyReason ? { early_reason: earlyReason } : {}),
    });
    return data;
  },

  /** Permanent delete; emails that sent it stay, unlinked. */
  async remove(id: number) {
    await api.delete(`/certificates/${id}/`);
  },

  async cancel(id: number, reason: string) {
    const { data } = await api.post<Certificate>(`/certificates/${id}/cancel/`, { reason });
    return data;
  },

  async completeShift(batchId: number, shiftId: number, reason: string) {
    const { data } = await api.post<CourseBatch>(`/course-batches/${batchId}/shifts/${shiftId}/complete/`, { reason });
    return data;
  },

  async reopenShift(batchId: number, shiftId: number, reason: string) {
    const { data } = await api.post<CourseBatch>(`/course-batches/${batchId}/shifts/${shiftId}/reopen/`, { reason });
    return data;
  },

  async getSettings() {
    const { data } = await api.get<CertificateSettings>("/settings/certificate/");
    return data;
  },

  async saveSettings(form: CertificateSettingsForm) {
    const { data } = await api.put<CertificateSettings>("/settings/certificate/", form);
    return data;
  },
};
