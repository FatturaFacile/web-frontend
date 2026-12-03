import {
  CfBlock,
  CfCondition,
  CfDefinition,
  CfLayout,
  CfLayoutSection,
  CfOperator,
  CfRuleGroup,
} from '@core';
import { evaluateFormula, FormulaContext } from './custom-fields.formula';

export const CF_MODULE = 'custom_fields';

export type CfValues = Record<string, unknown>;

export const isEmptyValue = (value: unknown): boolean =>
  value === null ||
  value === undefined ||
  value === '' ||
  (Array.isArray(value) && value.length === 0);

/** Context read by the formulas and rules: standard fields at the top, custom fields under `custom` and, when not shadowed, at the top too. */
export function buildContext(standard: CfValues, custom: CfValues): FormulaContext {
  return { ...custom, ...standard, custom };
}

function readPath(path: string, context: CfValues): unknown {
  let value: unknown = context;
  for (const segment of path.split('.')) {
    if (value !== null && typeof value === 'object' && Object.hasOwn(value as CfValues, segment)) {
      value = (value as CfValues)[segment];
    } else {
      return null;
    }
  }
  return value;
}

const looseEquals = (a: unknown, b: unknown): boolean => {
  if (typeof a === 'boolean' || typeof b === 'boolean') {
    return toBool(a) === toBool(b);
  }
  if (
    a !== '' &&
    b !== '' &&
    !Number.isNaN(Number(a)) &&
    !Number.isNaN(Number(b)) &&
    a !== null &&
    b !== null
  ) {
    return Number(a) === Number(b);
  }
  return String(a ?? '') === String(b ?? '');
};

const toBool = (value: unknown): boolean =>
  value === true || value === 1 || value === '1' || value === 'true';

const inList = (needle: unknown, list: unknown[]): boolean =>
  Array.isArray(needle)
    ? needle.some((item) => inList(item, list))
    : list.some((item) => looseEquals(needle, item));

function compareCondition(condition: CfCondition, context: CfValues): boolean {
  const actual = readPath(condition.field, context);
  const expected = condition.value;
  const numeric = (): boolean =>
    !isEmptyValue(actual) &&
    !isEmptyValue(expected) &&
    !Number.isNaN(Number(actual)) &&
    !Number.isNaN(Number(expected));
  const operators: Record<CfOperator, () => boolean> = {
    eq: () => looseEquals(actual, expected),
    neq: () => !looseEquals(actual, expected),
    in: () => Array.isArray(expected) && inList(actual, expected),
    not_in: () => Array.isArray(expected) && !inList(actual, expected),
    gt: () => numeric() && Number(actual) > Number(expected),
    gte: () => numeric() && Number(actual) >= Number(expected),
    lt: () => numeric() && Number(actual) < Number(expected),
    lte: () => numeric() && Number(actual) <= Number(expected),
    empty: () => isEmptyValue(actual),
    not_empty: () => !isEmptyValue(actual),
    contains: () =>
      Array.isArray(actual)
        ? inList(expected, actual)
        : typeof actual === 'string' &&
          typeof expected === 'string' &&
          expected !== '' &&
          actual.toLowerCase().includes(expected.toLowerCase()),
  };
  return operators[condition.operator]?.() ?? false;
}

const isGroup = (node: CfCondition | CfRuleGroup): node is CfRuleGroup => 'conditions' in node;

/** AND / OR groups of comparisons (nestable). A missing or empty rule is always true. Same semantics as the API evaluator. */
export function rulePasses(
  rule: CfRuleGroup | null | undefined,
  context: CfValues,
  depth = 0,
): boolean {
  if (!rule || rule.conditions.length === 0) {
    return true;
  }
  if (depth > 6) {
    return false;
  }
  const any = rule.combinator === 'or';
  for (const node of rule.conditions) {
    const result = isGroup(node)
      ? rulePasses(node, context, depth + 1)
      : compareCondition(node, context);
    if (any && result) {
      return true;
    }
    if (!any && !result) {
      return false;
    }
  }
  return !any;
}

export function emptyRule(): CfRuleGroup {
  return { combinator: 'and', conditions: [] };
}

export function normalizeRule(rule: CfRuleGroup | null): CfRuleGroup | null {
  return rule && rule.conditions.length > 0 ? rule : null;
}

/** Is the field shown for the current values? */
export function isVisible(definition: CfDefinition, context: CfValues): boolean {
  return rulePasses(definition.visibility_rule, context);
}

/** Is the field required for the current values (always, or by its conditional rule)? Hidden fields are never required. */
export function isRequired(definition: CfDefinition, context: CfValues): boolean {
  if (!isVisible(definition, context)) {
    return false;
  }
  return (
    definition.is_required ||
    (definition.required_rule !== null && rulePasses(definition.required_rule, context))
  );
}

/** Translation key of the first problem of a value (null when valid): the same checks as the API rules. */
export function validateValue(
  definition: CfDefinition,
  value: unknown,
  required: boolean,
): string | null {
  if (definition.type === 'formula') {
    return null;
  }
  if (isEmptyValue(value)) {
    return required ? 'CUSTOM_FIELDS.UI.err_required' : null;
  }
  const config = definition.config ?? {};
  switch (definition.type) {
    case 'text': {
      const text = String(value);
      if (config.max_length != null && text.length > config.max_length) {
        return 'CUSTOM_FIELDS.UI.err_max';
      }
      if (config.min_length != null && text.length < config.min_length) {
        return 'CUSTOM_FIELDS.UI.err_min';
      }
      if (config.pattern) {
        try {
          return new RegExp(config.pattern, 'u').test(text) ? null : 'CUSTOM_FIELDS.UI.err_pattern';
        } catch {
          return null;
        }
      }
      return null;
    }
    case 'number': {
      const n = Number(value);
      if (Number.isNaN(n)) {
        return 'CUSTOM_FIELDS.UI.err_number';
      }
      if (config.min != null && n < config.min) {
        return 'CUSTOM_FIELDS.UI.err_min';
      }
      if (config.max != null && n > config.max) {
        return 'CUSTOM_FIELDS.UI.err_max';
      }
      return null;
    }
    case 'select':
      return (config.options ?? []).some((option) => option.value === String(value))
        ? null
        : 'CUSTOM_FIELDS.UI.err_option';
    case 'multiselect':
      return Array.isArray(value) &&
        value.every((item) =>
          (config.options ?? []).some((option) => option.value === String(item)),
        )
        ? null
        : 'CUSTOM_FIELDS.UI.err_option';
    default:
      return null;
  }
}

/** Values of the formula fields for the current context (live preview; the server computes the stored value). */
export function computeFormulas(
  definitions: CfDefinition[],
  standard: CfValues,
  custom: CfValues,
): CfValues {
  const formulas = definitions.filter((definition) => definition.type === 'formula');
  const computed: CfValues = {};
  for (let pass = 0; pass <= formulas.length; pass++) {
    let changed = false;
    for (const definition of formulas) {
      let value: unknown = null;
      try {
        value = evaluateFormula(
          definition.config?.expression ?? '',
          buildContext(standard, { ...custom, ...computed }),
        );
      } catch {
        value = null;
      }
      const precision = definition.config?.precision;
      if (typeof value === 'number' && precision != null) {
        value = Number(value.toFixed(precision));
      }
      if (computed[definition.key] !== value) {
        computed[definition.key] = value;
        changed = true;
      }
    }
    if (!changed) {
      break;
    }
  }
  return computed;
}

/** Text of a stored value for a grid cell or a read-only view. */
export function displayValue(
  definition: CfDefinition,
  value: unknown,
  display: Record<string, unknown> = {},
): string {
  const shown = display[definition.key] ?? value;
  if (isEmptyValue(shown)) {
    return '';
  }
  if (Array.isArray(shown)) {
    return shown.join(', ');
  }
  if (typeof shown === 'boolean') {
    return shown ? '✓' : '—';
  }
  return String(shown);
}

export function slugifyKey(label: string): string {
  const slug = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  return /^[a-z]/.test(slug) ? slug : slug === '' ? '' : `f_${slug}`;
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export function newKey(prefix: string, taken: string[]): string {
  let index = taken.length + 1;
  while (taken.includes(`${prefix}_${index}`)) {
    index++;
  }
  return `${prefix}_${index}`;
}

/** The layout with the given fields placed in the last section when they are in no section yet (fields created after the layout was saved). */
export function withUnplacedFields(layout: CfLayout, keys: string[]): CfLayout {
  const placed = new Set(
    layout.tabs.flatMap((tab) => tab.sections.flatMap((section) => section.fields)),
  );
  const missing = keys.filter((key) => !placed.has(key));
  const tabs = layout.tabs.map((tab) => ({
    ...tab,
    sections: tab.sections.map((section) => ({ ...section, fields: [...section.fields] })),
  }));
  const lastTab = tabs[tabs.length - 1];
  const lastSection = lastTab?.sections[lastTab.sections.length - 1];
  if (missing.length > 0 && lastSection) {
    lastSection.fields.push(...missing);
  }
  return { tabs };
}

export function blankSection(key: string): CfLayoutSection {
  return { key, label: null, collapsible: false, collapsed: false, columns: 2, fields: [] };
}

/** Is the label a dictionary key (system defaults) or text typed by the administrator? */
export const isDictionaryKey = (label: string | null): boolean =>
  label !== null && /^CUSTOM_FIELDS\.[A-Z_]+\.[A-Za-z0-9_.-]+$/.test(label);

/** The fields of a layout in display order, resolved against the definitions (unknown keys are skipped). */
export function orderedFields(layout: CfLayout, definitions: CfDefinition[]): CfDefinition[] {
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
  return layout.tabs.flatMap((tab) =>
    tab.sections.flatMap((section) =>
      section.fields.map((key) => byKey.get(key)).filter((d): d is CfDefinition => d !== undefined),
    ),
  );
}

/** Id of a new block of the template designer. */
export function blockId(type: string, blocks: CfBlock[]): string {
  return newKey(
    type,
    blocks.map((block) => block.id),
  );
}

/** The layout with a field moved to the given section (removed from wherever it was). */
export function placeField(
  layout: CfLayout,
  key: string,
  tabIndex: number,
  sectionIndex: number,
  position?: number,
): CfLayout {
  const tabs = layout.tabs.map((tab) => ({
    ...tab,
    sections: tab.sections.map((section) => ({
      ...section,
      fields: section.fields.filter((field) => field !== key),
    })),
  }));
  const target = tabs[tabIndex]?.sections[sectionIndex];
  if (target) {
    target.fields.splice(position ?? target.fields.length, 0, key);
  }
  return { tabs };
}

/** The layout without a field (when it is archived). */
export function removeField(layout: CfLayout, key: string): CfLayout {
  return {
    tabs: layout.tabs.map((tab) => ({
      ...tab,
      sections: tab.sections.map((section) => ({
        ...section,
        fields: section.fields.filter((field) => field !== key),
      })),
    })),
  };
}

/** The values to send on a save: the current ones, and null for each value that was stored and is now cleared (the API merges, an empty value clears the field). */
export function valuesToSave(original: CfValues | null | undefined, current: CfValues): CfValues {
  const result: CfValues = { ...current };
  for (const key of Object.keys(original ?? {})) {
    if (!(key in current)) {
      result[key] = null;
    }
  }
  return result;
}
