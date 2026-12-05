import type { FormEvent } from "react";

/** The longest phone number a lead keeps. */
export const PHONE_MAX_LENGTH = 20;

/**
 * What a phone field keeps, typed or pasted: digits, + - ( ) and spaces, up to
 * 20 characters. Other characters are dropped first, so they don't use up the 20.
 */
export function cleanPhoneInput(value: string): string {
  return value.replace(/[^0-9+\-() ]/g, "").slice(0, PHONE_MAX_LENGTH);
}

/** Stops a single typed key a phone field doesn't keep, so the cursor stays put. */
export function blockNonPhoneInput(e: FormEvent<HTMLInputElement>) {
  const typed = (e.nativeEvent as InputEvent).data;
  if (typed?.length === 1 && /[^0-9+\-() ]/.test(typed)) e.preventDefault();
}

/** `tel:` link for the device dialer — keep digits and a leading +. */
export function telHref(phone: string | null | undefined): string {
  if (!phone) return "#";
  return `tel:${phone.replace(/[^0-9+]/g, "")}`;
}

/** wa.me link — a bare 10-digit number (no +) gets Nepal's 977 country code. */
export function whatsappHref(phone: string | null | undefined): string {
  if (!phone) return "#";
  let d = phone.replace(/[^0-9]/g, "");
  if (!phone.trim().startsWith("+") && !d.startsWith("977") && d.length === 10) d = `977${d}`;
  return `https://wa.me/${d}`;
}
