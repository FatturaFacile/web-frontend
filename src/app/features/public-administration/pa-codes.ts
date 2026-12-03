import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/**
 * Format rules of the codes of the public administration invoicing (issue #285). They mirror the patterns the API
 * publishes in `catalogs.patterns` of the dictionary, so the form answers before the request: the API stays the authority.
 */

/** CIG: 10 alphanumeric characters (SmartCIG included). */
export const CIG_PATTERN = /^[0-9A-Za-z]{10}$/;
/** CUP: 15 alphanumeric characters, the first one a letter. */
export const CUP_PATTERN = /^[A-Za-z][0-9A-Za-z]{14}$/;
/** Codice Univoco Ufficio of IPA: 6 alphanumeric characters. */
export const IPA_CODE_PATTERN = /^[0-9A-Za-z]{6}$/;
/** Recipient code of a private party: 7 alphanumeric characters. */
export const PRIVATE_RECIPIENT_PATTERN = /^[0-9A-Za-z]{7}$/;
/** PEPPOL endpoint of an NSO entity: scheme and identifier (`0201:ABC123`). */
export const NSO_ENDPOINT_PATTERN = /^\d{4}:[0-9A-Za-z._-]{1,50}$/;

/** Error names set by the validators below (the keys the templates read). */
export const PA_ERRORS = ['paCig', 'paCup', 'paIpaCode', 'paNsoEndpoint', 'sdiCode'] as const;

/** Code as the API stores it: trimmed and upper-cased; an empty field is null. */
export function normalizeCode(value: string | null | undefined): string | null {
  const text = (value ?? '').trim().toUpperCase();
  return text === '' ? null : text;
}

export function isValidCig(value: string | null | undefined): boolean {
  return CIG_PATTERN.test((value ?? '').trim());
}

export function isValidCup(value: string | null | undefined): boolean {
  return CUP_PATTERN.test((value ?? '').trim());
}

export function isValidIpaCode(value: string | null | undefined): boolean {
  return IPA_CODE_PATTERN.test((value ?? '').trim());
}

export function isValidNsoEndpoint(value: string | null | undefined): boolean {
  return NSO_ENDPOINT_PATTERN.test((value ?? '').trim());
}

/** Whether a recipient code is valid: 6 characters for a public administration, 7 for a private party. */
export function isValidRecipientCode(
  value: string | null | undefined,
  publicAdministration: boolean,
): boolean {
  return publicAdministration
    ? isValidIpaCode(value)
    : PRIVATE_RECIPIENT_PATTERN.test((value ?? '').trim());
}

/** Applies `isValid` to a filled value; an empty value is left to `required`. */
function whenFilled(error: string, isValid: (value: string) => boolean): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const value = String(control.value ?? '').trim();
    return value === '' || isValid(value) ? null : { [error]: true };
  };
}

export const cigValidator: ValidatorFn = whenFilled('paCig', isValidCig);
export const cupValidator: ValidatorFn = whenFilled('paCup', isValidCup);
export const ipaCodeValidator: ValidatorFn = whenFilled('paIpaCode', isValidIpaCode);
export const nsoEndpointValidator: ValidatorFn = whenFilled('paNsoEndpoint', isValidNsoEndpoint);

/**
 * Recipient code of the customer form: 7 characters, or 6 once the customer is a public administration.
 * It keeps the error name of the existing rule (`sdiCode`).
 */
export function recipientCodeValidator(publicAdministration: () => boolean): ValidatorFn {
  return whenFilled('sdiCode', (value) => isValidRecipientCode(value, publicAdministration()));
}

/** Name of the first PA format error of a control, if any (the template maps it to a dictionary key). */
export function paErrorOf(control: AbstractControl | null): (typeof PA_ERRORS)[number] | null {
  if (!control) {
    return null;
  }
  return PA_ERRORS.find((name) => control.hasError(name)) ?? null;
}

/** Keeps a code control in capitals while the user types; returns the function that stops it. */
export function keepUpperCase(control: AbstractControl<string>): () => void {
  const subscription = control.valueChanges.subscribe((value) => {
    const upper = value.toUpperCase();
    if (upper !== value) {
      control.setValue(upper, { emitEvent: false });
    }
  });
  return () => subscription.unsubscribe();
}
