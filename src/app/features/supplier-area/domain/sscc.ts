/** A GS1 Serial Shipping Container Code (SSCC-18): 18 digits, the last one is the GS1 mod-10 check digit. */
export const SSCC_LENGTH = 18;

/**
 * Digits only, like the server does (`Sscc::normalize`): spaces, dashes and the `(00)` application identifier of a
 * printed label are dropped; the 20 digit form scanned from a GS1-128 symbol (`00` + SSCC) gives the SSCC.
 */
export function normalizeSscc(raw: string): string {
  const digits = raw.replace(/[\s\-()]/g, '');
  if (digits.length === SSCC_LENGTH + 2 && digits.startsWith('00') && /^\d+$/.test(digits)) {
    return digits.slice(2);
  }
  return digits;
}

/** GS1 mod-10 check digit of a digit string: weights 3, 1, 3, ... from the rightmost digit, `(10 - sum % 10) % 10`. */
export function gs1CheckDigit(digits: string): number {
  if (digits === '' || !/^\d+$/.test(digits)) {
    throw new Error('The check digit is computed from digits only.');
  }
  let sum = 0;
  let weight = 3;
  for (let index = digits.length - 1; index >= 0; index--) {
    sum += Number(digits[index]) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}

/** True for 18 digits whose last digit is the correct GS1 check digit (the printed or scanned forms are accepted). */
export function isValidSscc(raw: string): boolean {
  const sscc = normalizeSscc(raw);
  return (
    sscc.length === SSCC_LENGTH &&
    /^\d+$/.test(sscc) &&
    gs1CheckDigit(sscc.slice(0, SSCC_LENGTH - 1)) === Number(sscc[SSCC_LENGTH - 1])
  );
}

/** The SSCC as the server stores it (18 digits), whatever form the supplier typed or scanned. */
export function ssccForPayload(raw: string): string {
  return normalizeSscc(raw);
}
