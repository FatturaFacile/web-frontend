/**
 * Minimal ICU message formatting for the dictionary strings served by the API: `{name}` placeholders and
 * `{count, plural, =0 {none} one {# invoice} other {# invoices}}` selectors (nested placeholders and `#` are supported).
 * Anything that cannot be resolved (missing parameter, malformed selector) is left as written: formatting never throws.
 */

export type MessageParams = Record<string, string | number>;

/** Index of the brace closing the one opened at `start`, or -1. */
function closingBrace(text: string, start: number): number {
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') {
      depth++;
    } else if (text[i] === '}') {
      depth--;
      if (depth === 0) {
        return i;
      }
    }
  }
  return -1;
}

/** Parses `one {..} other {..}` into its selector → body map, or null when malformed. */
function parseCases(source: string): Map<string, string> | null {
  const cases = new Map<string, string>();
  let i = 0;
  while (i < source.length) {
    while (i < source.length && /\s/.test(source[i])) {
      i++;
    }
    if (i >= source.length) {
      break;
    }
    const open = source.indexOf('{', i);
    if (open === -1) {
      return null;
    }
    const selector = source.slice(i, open).trim();
    const close = closingBrace(source, open);
    if (!selector || close === -1) {
      return null;
    }
    cases.set(selector, source.slice(open + 1, close));
    i = close + 1;
  }
  return cases.size > 0 ? cases : null;
}

/** Interpolates placeholders and plural selectors; `onMissing` is called for every placeholder without a parameter. */
export function formatMessage(
  text: string,
  params: MessageParams,
  locale: string,
  onMissing?: (name: string) => void,
): string {
  let result = '';
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char !== '{') {
      result += char;
      i++;
      continue;
    }
    const close = closingBrace(text, i);
    if (close === -1) {
      result += text.slice(i);
      break;
    }
    const inner = text.slice(i + 1, close);
    result += formatPlaceholder(inner, params, locale, onMissing) ?? text.slice(i, close + 1);
    i = close + 1;
  }
  return result;
}

/** The text of one `{...}` group, or null to keep it as written. */
function formatPlaceholder(
  inner: string,
  params: MessageParams,
  locale: string,
  onMissing?: (name: string) => void,
): string | null {
  const firstComma = inner.indexOf(',');
  const name = (firstComma === -1 ? inner : inner.slice(0, firstComma)).trim();
  if (!/^\w+$/.test(name)) {
    return null;
  }
  if (!(name in params)) {
    onMissing?.(name);
    return null;
  }
  const value = params[name];
  if (firstComma === -1) {
    return String(value);
  }

  const rest = inner.slice(firstComma + 1);
  const secondComma = rest.indexOf(',');
  if (secondComma === -1 || rest.slice(0, secondComma).trim() !== 'plural') {
    return null;
  }
  const cases = parseCases(rest.slice(secondComma + 1));
  const count = Number(value);
  if (!cases || Number.isNaN(count)) {
    return null;
  }

  const category = new Intl.PluralRules(locale).select(count);
  const body = cases.get(`=${count}`) ?? cases.get(category) ?? cases.get('other');
  if (body === undefined) {
    return null;
  }
  const formatted = new Intl.NumberFormat(locale).format(count);
  return formatMessage(body.replace(/#/g, formatted), params, locale, onMissing);
}
