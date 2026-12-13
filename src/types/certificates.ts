/** A completion certificate (GET /certificates/). */
export interface Certificate {
  id: number;
  number: string;
  enrollment: number;
  lead: number;
  student_id: string | null;
  course_batch: number;
  batch_shift: number | null;
  shift_name: string | null;
  student_name: string;
  course_name: string;
  batch_name: string;
  start_date: string | null;
  completed_on: string;
  issued_at: string;
  issued_by_name: string | null;
  cancelled_at: string | null;
  cancelled_by_name: string | null;
  cancel_reason: string;
  verify_link: string;
  /** null = saved only, never emailed. */
  email_sent_at: string | null;
  email_attempts: number;
  /** Dated after the day it was given; early_reason says why. */
  issued_early: boolean;
  early_reason: string;
  /** When the student was found to have left the batch before completed_on. */
  left_early_noticed_at: string | null;
}

export interface CertificateListParams {
  course_batch?: number;
  enrollment?: number;
  status?: "valid" | "cancelled";
  /** Live certificates dated after today. */
  early?: boolean;
  search?: string;
  page?: number;
  page_size?: number;
}

/** POST /certificates/give/: the date on the certificate (today when left out), and Save and send or Save only. */
export interface GiveCertificatesOptions {
  completedOn?: string;
  /** Needed when completedOn is after today (issuing early). */
  earlyReason?: string;
  send: boolean;
}

/** POST /certificates/give/ */
export interface GiveCertificatesResult {
  given: Certificate[];
  /** Students who already had a live certificate for the batch. */
  had: number;
}

/** GET /public/certificates/{number}/ — no sign in. */
export interface CertificateCheck {
  organisation: { name: string; logo_url: string };
  number: string;
  student_name: string;
  course_name: string;
  batch_name: string;
  start_date: string | null;
  completed_on: string;
  status: "valid" | "cancelled";
}

/** Settings › Certificate. */
export interface CertificateSettings {
  signer_name: string;
  signer_title: string;
  signature_url: string;
  stamp_url: string;
  /** A Google Chat link is saved; the link itself is never sent back. */
  chat_webhook_set: boolean;
  updated_at: string | null;
  updated_by_name: string;
}

export type CertificateSettingsForm = Omit<
  CertificateSettings,
  "updated_at" | "updated_by_name" | "chat_webhook_set"
> & {
  /** A new Google Chat link; blank keeps the saved one. */
  chat_webhook?: string;
  chat_webhook_clear?: boolean;
};
