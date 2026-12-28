/** Characters that only separate digit groups in every supported locale: whitespace and apostrophes. */
const IGNORED_CHARACTERS = /[\s'’]/g;

/**
 * Parses a number typed or pasted by a user in any of the supported conventions, so that "1.234,50",
 * "1,234.50", "1'234.50" and "1 234,50" all read as 1234.5.
 *
 * Rules: the text is trimmed; spaces, non-breaking spaces and apostrophes are removed; one leading minus is
 * allowed. When both "." and "," occur, the last one is the decimal separator and the other one must group the
 * thousands correctly. A separator that occurs several times groups the thousands. A separator that occurs once
 * is the decimal separator, unless it is the grouping character of the locale ("." for `it-IT`, "," for `en`),
 * is followed by exactly three digits and preceded by one to three digits other than "0".
 *
 * @param input The text of the field.
 * @param locale The locale the user writes in, such as `it-IT` or `en`.
 * @returns The number, or null when the text is empty or not a number.
 */
export function parseDecimal(input: string | null | undefined, locale: string): number | null {
  const cleaned = (input ?? '').trim().replace(IGNORED_CHARACTERS, '');
  const negative = cleaned.startsWith('-');
  const digits = negative ? cleaned.slice(1) : cleaned;
  if (!/^[\d.,]+$/.test(digits) || !/\d/.test(digits)) {
    return null;
  }

  const normalized = normalizeSeparators(digits, locale);
  if (normalized === null) {
    return null;
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    return null;
  }
  return negative && value !== 0 ? -value : value;
}

/** Rewrites digits and separators to the JavaScript notation, or null when the separators make no sense. */
function normalizeSeparators(text: string, locale: string): string | null {
  const lastDot = text.lastIndexOf('.');
  const lastComma = text.lastIndexOf(',');

  if (lastDot >= 0 && lastComma >= 0) {
    const decimalAt = Math.max(lastDot, lastComma);
    const grouping = text[decimalAt] === '.' ? ',' : '.';
    const integer = removeGrouping(text.slice(0, decimalAt), grouping);
    return integer === null ? null : `${integer}.${text.slice(decimalAt + 1)}`;
  }

  if (lastDot < 0 && lastComma < 0) {
    return text;
  }

  const separator = lastDot >= 0 ? '.' : ',';
  const parts = text.split(separator);
  if (parts.length > 2) {
    return removeGrouping(text, separator);
  }

  const [integer, fraction] = parts;
  const groupsThousands =
    separator === groupingCharacter(locale) &&
    fraction.length === 3 &&
    /^\d{1,3}$/.test(integer) &&
    integer !== '0';
  return groupsThousands ? `${integer}${fraction}` : `${integer}.${fraction}`;
}

/** The digits without the separator, or null unless it splits them into thousands groups. */
function removeGrouping(text: string, separator: string): string | null {
  const [first, ...groups] = text.split(separator);
  const valid =
    /^\d{1,3}$/.test(first) && first !== '0' && groups.every((group) => /^\d{3}$/.test(group));
  return valid ? first + groups.join('') : null;
}

/** The "." or "," a locale groups thousands with; Swiss locales use apostrophes, which are removed beforehand. */
function groupingCharacter(locale: string): string | null {
  if (locale === 'it-IT') {
    return '.';
  }
  return locale === 'en' || locale.startsWith('en-') ? ',' : null;
}
