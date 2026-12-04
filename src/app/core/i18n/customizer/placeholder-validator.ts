/**
 * Client-side twin of the placeholder validator of the API (IcuPlaceholderValidator): a customised text must keep every placeholder of
 * the system text — `{{name}}`, `{name}`, `{0}` and the ICU `{count, plural, one {…} other {…}}` / `select` blocks, nested ones included —
 * and must not rename or invent one. The editor shows the result live and disables "Save" while it is not valid; the API stays the
 * authority and answers 422 for anything this check lets through.
 */

export type PlaceholderStyle = 'mustache' | 'simple' | 'icu';

export interface Placeholder {
  /** The placeholder as written in the text, e.g. `{{customerName}}` or `{count, plural, one {#} other {#}}`. */
  readonly token: string;
  readonly name: string;
  readonly style: PlaceholderStyle;
  /** `mustache`, `simple` or the ICU type (`plural`, `select`, `selectordinal`, `number`, `date`, `time`). */
  readonly type: string;
  readonly branches: readonly string[];
}

export type PlaceholderErrorCode =
  | 'missing_placeholder'
  | 'unknown_placeholder'
  | 'unbalanced_braces'
  | 'malformed_placeholder'
  | 'icu_type_mismatch'
  | 'icu_missing_other';

export interface PlaceholderError {
  readonly code: PlaceholderErrorCode;
  readonly placeholder: string | null;
}

export interface PlaceholderValidation {
  readonly valid: boolean;
  readonly errors: readonly PlaceholderError[];
  /** The placeholders of the system text, in order of appearance. */
  readonly required: readonly string[];
}

interface Extracted {
  readonly placeholders: Map<string, Placeholder>;
  readonly errors: PlaceholderError[];
}

const BRANCH_TYPES = new Set(['plural', 'select', 'selectordinal']);
const FORMAT_TYPES = new Set(['number', 'date', 'time']);
const NAME = /^(?:[A-Za-z_][A-Za-z0-9_.-]*|\d+)$/;

/** Offset of the brace that closes the one opened at `open`, or -1 when the text ends first. */
function matchingBrace(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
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

function scan(text: string, found: Map<string, Placeholder>, errors: PlaceholderError[]): void {
  let i = 0;
  while (i < text.length) {
    const char = text[i];

    if (char === '}') {
      errors.push({ code: 'unbalanced_braces', placeholder: null });
      i++;
      continue;
    }

    if (char !== '{') {
      i++;
      continue;
    }

    if (text[i + 1] === '{') {
      const end = text.indexOf('}}', i + 2);
      if (end === -1) {
        errors.push({ code: 'unbalanced_braces', placeholder: null });
        return;
      }
      const token = text.slice(i, end + 2);
      const name = text.slice(i + 2, end).trim();
      if (NAME.test(name)) {
        found.set(`m:${name}`, { token, name, style: 'mustache', type: 'mustache', branches: [] });
      } else {
        errors.push({ code: 'malformed_placeholder', placeholder: token });
      }
      i = end + 2;
      continue;
    }

    const close = matchingBrace(text, i);
    if (close === -1) {
      errors.push({ code: 'unbalanced_braces', placeholder: null });
      return;
    }

    parseBody(text.slice(i + 1, close), text.slice(i, close + 1), found, errors);
    i = close + 1;
  }
}

function parseBody(
  body: string,
  token: string,
  found: Map<string, Placeholder>,
  errors: PlaceholderError[],
): void {
  const comma = body.indexOf(',');

  if (comma === -1) {
    const name = body.trim();
    if (!NAME.test(name)) {
      errors.push({ code: 'malformed_placeholder', placeholder: token });
      return;
    }
    found.set(`s:${name}`, { token, name, style: 'simple', type: 'simple', branches: [] });
    return;
  }

  const name = body.slice(0, comma).trim();
  const rest = body.slice(comma + 1).trimStart();
  const parts = /^([A-Za-z]+)\s*(?:,([\s\S]*))?$/.exec(rest);

  if (!NAME.test(name) || parts === null) {
    errors.push({ code: 'malformed_placeholder', placeholder: token });
    return;
  }

  const type = parts[1].toLowerCase();
  const tail = parts[2] ?? '';

  if (FORMAT_TYPES.has(type)) {
    found.set(`i:${name}`, { token, name, style: 'icu', type, branches: [] });
    return;
  }

  if (!BRANCH_TYPES.has(type)) {
    errors.push({ code: 'malformed_placeholder', placeholder: token });
    return;
  }

  const branches = parseBranches(tail.replace(/^\s*offset:\s*\d+/, ''), found, errors);
  if (branches === null || branches.length === 0) {
    errors.push({ code: 'malformed_placeholder', placeholder: token });
    return;
  }

  found.set(`i:${name}`, { token, name, style: 'icu', type, branches });
}

function parseBranches(
  tail: string,
  found: Map<string, Placeholder>,
  errors: PlaceholderError[],
): string[] | null {
  const branches: string[] = [];
  let offset = 0;

  while (offset < tail.length) {
    if (tail.slice(offset).trim() === '') {
      break;
    }

    const selector = /^\s*(=\d+|[A-Za-z]+)\s*\{/.exec(tail.slice(offset));
    if (selector === null) {
      return null;
    }

    const open = offset + selector[0].length - 1;
    const close = matchingBrace(tail, open);
    if (close === -1) {
      return null;
    }

    branches.push(selector[1]);
    scan(tail.slice(open + 1, close), found, errors);
    offset = close + 1;
  }

  return branches;
}

/** The placeholders of a text and the errors that make it malformed. */
export function extractPlaceholders(text: string): Extracted {
  const found = new Map<string, Placeholder>();
  const errors: PlaceholderError[] = [];
  scan(text, found, errors);

  // `{count}` written inside the branches of `{count, plural, …}` is the same variable, not another one.
  for (const [id, placeholder] of [...found]) {
    if (placeholder.style === 'simple' && found.has(`i:${placeholder.name}`)) {
      found.delete(id);
    }
  }

  return { placeholders: found, errors };
}

/** The placeholders of a text, in order of appearance, for the editor chips. */
export function listPlaceholders(text: string): Placeholder[] {
  return [...extractPlaceholders(text).placeholders.values()];
}

function counterpart(pool: Map<string, Placeholder>, needle: Placeholder): Placeholder | undefined {
  if (needle.style === 'mustache') {
    return pool.get(`m:${needle.name}`);
  }
  return pool.get(`i:${needle.name}`) ?? pool.get(`s:${needle.name}`);
}

/**
 * Compares a customised text with the system text: every placeholder must survive, none may be renamed, invented or malformed, the
 * braces must be balanced and an ICU block keeps its type and its `other` branch.
 */
export function validatePlaceholders(source: string, candidate: string): PlaceholderValidation {
  const required = extractPlaceholders(source).placeholders;
  const requiredTokens = [...required.values()].map((placeholder) => placeholder.token);
  const actual = extractPlaceholders(candidate);

  if (actual.errors.length > 0) {
    return { valid: false, errors: actual.errors, required: requiredTokens };
  }

  const errors: PlaceholderError[] = [];

  for (const placeholder of required.values()) {
    const match = counterpart(actual.placeholders, placeholder);

    if (match === undefined) {
      errors.push({ code: 'missing_placeholder', placeholder: placeholder.token });
      continue;
    }

    if (placeholder.style === 'icu' && match.style === 'icu') {
      if (placeholder.type !== match.type) {
        errors.push({ code: 'icu_type_mismatch', placeholder: placeholder.name });
      } else if (BRANCH_TYPES.has(match.type) && !match.branches.includes('other')) {
        errors.push({ code: 'icu_missing_other', placeholder: placeholder.name });
      }
    } else if (placeholder.style === 'icu') {
      errors.push({ code: 'icu_type_mismatch', placeholder: placeholder.name });
    }
  }

  for (const placeholder of actual.placeholders.values()) {
    if (counterpart(required, placeholder) === undefined) {
      errors.push({ code: 'unknown_placeholder', placeholder: placeholder.token });
    }
  }

  return { valid: errors.length === 0, errors, required: requiredTokens };
}

/** The translation key (in the dictionary) of the message the editor shows for a placeholder error. */
export function placeholderErrorKey(code: PlaceholderErrorCode): string {
  return `I18N_CUSTOMIZER.VALIDATION.${code.toUpperCase()}`;
}
