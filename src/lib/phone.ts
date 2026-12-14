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

/** The digits of a number, without a leading 977: "+977 980-029" → "980029". */
function numberDigits(text: string): string {
  const t = text.trim();
  const digits = t.replace(/\D/g, "");
  if (t.startsWith("+977")) return digits.slice(3);
  if (digits.startsWith("00977")) return digits.slice(5);
  if (digits.length > 10 && digits.startsWith("977")) return digits.slice(3);
  return digits;
}

/** The same number however each was typed: "+977 980-0000001" is "9800000001". */
export function sameNumber(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && numberDigits(a) === numberDigits(b);
}

/** A search that is only a number finds the phone however either was typed: 980029 finds 980-0290000. */
export function phoneMatchesSearch(phone: string | null | undefined, search: string): boolean {
  if (!phone || !/^\+?[\d\s\-().]+$/.test(search.trim())) return false;
  const wanted = numberDigits(search);
  return wanted.length >= 3 && numberDigits(phone).includes(wanted);
}
