import { describe, expect, it } from 'vitest';
import { CfDefinition, CfLayout, CfRuleGroup } from '@core';
import {
  blankSection,
  buildContext,
  computeFormulas,
  displayValue,
  emptyRule,
  isDictionaryKey,
  isEmptyValue,
  isRequired,
  isVisible,
  moveItem,
  newKey,
  normalizeRule,
  orderedFields,
  placeField,
  removeField,
  rulePasses,
  slugifyKey,
  validateValue,
  valuesToSave,
  withUnplacedFields,
} from './custom-fields.util';

function definition(overrides: Partial<CfDefinition> = {}): CfDefinition {
  return {
    id: 'id-1',
    entity_type: 'customer',
    key: 'field',
    label: 'Field',
    type: 'text',
    config: {},
    default_value: null,
    is_required: false,
    required_rule: null,
    visibility_rule: null,
    tab_key: null,
    section_key: null,
    position: 0,
    grid_span: 12,
    is_active: true,
    show_in_grid: false,
    archived_at: null,
    ...overrides,
  };
}

const chOnly: CfRuleGroup = {
  combinator: 'and',
  conditions: [{ field: 'country', operator: 'eq', value: 'CH' }],
};

const layout = (): CfLayout => ({
  tabs: [
    { key: 'main', label: 'Main', sections: [{ ...blankSection('basics'), fields: ['a', 'b'] }] },
    { key: 'extra', label: 'Extra', sections: [{ ...blankSection('more'), fields: ['c'] }] },
  ],
});

describe('custom fields rules', () => {
  it('lets an empty or missing rule pass', () => {
    expect(rulePasses(null, {})).toBe(true);
    expect(rulePasses(emptyRule(), { a: 1 })).toBe(true);
    expect(normalizeRule(emptyRule())).toBeNull();
    expect(normalizeRule(chOnly)).toBe(chOnly);
  });

  it.each([
    [{ field: 'type', operator: 'eq', value: 'B2B' }, { type: 'B2B' }, true],
    [{ field: 'qty', operator: 'eq', value: '5' }, { qty: 5 }, true],
    [{ field: 'type', operator: 'neq', value: 'B2B' }, { type: 'B2C' }, true],
    [{ field: 'country', operator: 'in', value: ['IT', 'CH'] }, { country: 'CH' }, true],
    [{ field: 'country', operator: 'not_in', value: ['IT', 'CH'] }, { country: 'DE' }, true],
    [{ field: 'total', operator: 'gt', value: 100 }, { total: 100 }, false],
    [{ field: 'total', operator: 'gte', value: 100 }, { total: 100 }, true],
    [{ field: 'total', operator: 'lt', value: 100 }, { total: 99.5 }, true],
    [{ field: 'total', operator: 'lte', value: 100 }, { total: 100.01 }, false],
    [{ field: 'total', operator: 'gt', value: 100 }, { total: 'abc' }, false],
    [{ field: 'note', operator: 'empty' }, {}, true],
    [{ field: 'note', operator: 'not_empty' }, { note: 'x' }, true],
    [{ field: 'name', operator: 'contains', value: 'ACME' }, { name: 'The Acme Corp' }, true],
    [{ field: 'tags', operator: 'contains', value: 'b' }, { tags: ['a', 'b'] }, true],
    [{ field: 'custom.level', operator: 'eq', value: 'gold' }, { custom: { level: 'gold' } }, true],
  ] as const)('compares %j against %j', (condition, context, expected) => {
    expect(rulePasses({ combinator: 'and', conditions: [condition] }, context)).toBe(expected);
  });

  it('needs every condition for and, one for or, and nests groups', () => {
    const conditions = [
      { field: 'a', operator: 'eq', value: 1 },
      { field: 'b', operator: 'eq', value: 2 },
    ] as const;

    expect(rulePasses({ combinator: 'and', conditions: [...conditions] }, { a: 1, b: 3 })).toBe(
      false,
    );
    expect(rulePasses({ combinator: 'or', conditions: [...conditions] }, { a: 1, b: 3 })).toBe(
      true,
    );

    const nested: CfRuleGroup = {
      combinator: 'and',
      conditions: [
        { field: 'type', operator: 'eq', value: 'B2B' },
        {
          combinator: 'or',
          conditions: [
            { field: 'country', operator: 'eq', value: 'IT' },
            { field: 'country', operator: 'eq', value: 'CH' },
          ],
        },
      ],
    };
    expect(rulePasses(nested, { type: 'B2B', country: 'CH' })).toBe(true);
    expect(rulePasses(nested, { type: 'B2B', country: 'DE' })).toBe(false);
    expect(rulePasses(nested, { type: 'B2C', country: 'IT' })).toBe(false);
  });

  it('shows a field by its visibility rule and never requires a hidden field', () => {
    const field = definition({ is_required: true, visibility_rule: chOnly });

    expect(isVisible(field, { country: 'CH' })).toBe(true);
    expect(isVisible(field, { country: 'IT' })).toBe(false);
    expect(isRequired(field, { country: 'CH' })).toBe(true);
    expect(isRequired(field, { country: 'IT' })).toBe(false);
  });

  it('requires a field only when its conditional rule holds', () => {
    const field = definition({ required_rule: chOnly });

    expect(isRequired(field, { country: 'CH' })).toBe(true);
    expect(isRequired(field, { country: 'IT' })).toBe(false);
  });

  it('puts the custom values under custom and at the top without shadowing the standard fields', () => {
    expect(buildContext({ country: 'IT' }, { country: 'XX', tier: 'gold' })).toEqual({
      country: 'IT',
      tier: 'gold',
      custom: { country: 'XX', tier: 'gold' },
    });
  });

  it('does not read inherited properties', () => {
    expect(
      rulePasses(
        { combinator: 'and', conditions: [{ field: 'constructor', operator: 'not_empty' }] },
        {},
      ),
    ).toBe(false);
  });
});

describe('custom fields validation', () => {
  it('reports a missing required value and accepts an empty optional one', () => {
    expect(validateValue(definition(), '', true)).toBe('CUSTOM_FIELDS.UI.err_required');
    expect(validateValue(definition(), null, false)).toBeNull();
    expect(validateValue(definition(), [], true)).toBe('CUSTOM_FIELDS.UI.err_required');
    expect(isEmptyValue(0)).toBe(false);
    expect(isEmptyValue(false)).toBe(false);
  });

  it('checks the length and the pattern of a text', () => {
    const field = definition({ config: { min_length: 2, max_length: 5, pattern: '^[A-Z]+$' } });

    expect(validateValue(field, 'A', false)).toBe('CUSTOM_FIELDS.UI.err_min');
    expect(validateValue(field, 'ABCDEF', false)).toBe('CUSTOM_FIELDS.UI.err_max');
    expect(validateValue(field, 'abc', false)).toBe('CUSTOM_FIELDS.UI.err_pattern');
    expect(validateValue(field, 'ABC', false)).toBeNull();
  });

  it('ignores a pattern that does not compile', () => {
    expect(
      validateValue(definition({ config: { pattern: '([a-z' } }), 'anything', false),
    ).toBeNull();
  });

  it('checks the bounds of a number', () => {
    const field = definition({ type: 'number', config: { min: 1, max: 10 } });

    expect(validateValue(field, 'many', false)).toBe('CUSTOM_FIELDS.UI.err_number');
    expect(validateValue(field, 0, false)).toBe('CUSTOM_FIELDS.UI.err_min');
    expect(validateValue(field, 11, false)).toBe('CUSTOM_FIELDS.UI.err_max');
    expect(validateValue(field, '5', false)).toBeNull();
    expect(validateValue(field, 0, false)).not.toBeNull();
  });

  it('checks the options of a select and of a multiselect', () => {
    const options = [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B' },
    ];
    const select = definition({ type: 'select', config: { options } });
    const multi = definition({ type: 'multiselect', config: { options } });

    expect(validateValue(select, 'a', false)).toBeNull();
    expect(validateValue(select, 'z', false)).toBe('CUSTOM_FIELDS.UI.err_option');
    expect(validateValue(multi, ['a', 'b'], false)).toBeNull();
    expect(validateValue(multi, ['a', 'z'], false)).toBe('CUSTOM_FIELDS.UI.err_option');
    expect(validateValue(multi, 'a', false)).toBe('CUSTOM_FIELDS.UI.err_option');
  });

  it('never validates a formula', () => {
    expect(validateValue(definition({ type: 'formula' }), 'whatever', true)).toBeNull();
  });
});

describe('custom fields formulas and display', () => {
  const seats = definition({ key: 'seats', type: 'number' });
  const price = definition({ key: 'price', type: 'number' });
  const total = definition({
    key: 'total',
    type: 'formula',
    config: { expression: 'round(custom.seats * custom.price, 2)', precision: 2 },
  });
  const withVat = definition({
    key: 'with_vat',
    type: 'formula',
    config: { expression: 'round(custom.total * 1.081, 2)', precision: 2 },
  });

  it('computes the formulas, which can read each other', () => {
    expect(computeFormulas([seats, price, total, withVat], {}, { seats: 3, price: 19.9 })).toEqual({
      total: 59.7,
      with_vat: 64.54,
    });
  });

  it('reads the standard fields and yields null when a formula does not parse', () => {
    const net = definition({
      key: 'half',
      type: 'formula',
      config: { expression: 'total_net / 2' },
    });
    const broken = definition({ key: 'broken', type: 'formula', config: { expression: '1 +' } });

    expect(computeFormulas([net, broken], { total_net: 10 }, {})).toEqual({
      half: 5,
      broken: null,
    });
  });

  it('shows the display value first and formats lists and booleans', () => {
    const select = definition({ key: 'tier', type: 'select' });

    expect(displayValue(select, 'gold', { tier: 'Gold plan' })).toBe('Gold plan');
    expect(displayValue(select, 'gold')).toBe('gold');
    expect(displayValue(select, ['a', 'b'])).toBe('a, b');
    expect(displayValue(select, true)).toBe('✓');
    expect(displayValue(select, false)).toBe('—');
    expect(displayValue(select, null)).toBe('');
  });
});

describe('custom fields layout helpers', () => {
  it('turns a label into a safe key', () => {
    expect(slugifyKey('Codice Cliente')).toBe('codice_cliente');
    expect(slugifyKey('Città / Região')).toBe('citta_regiao');
    expect(slugifyKey('2nd contact')).toBe('f_2nd_contact');
    expect(slugifyKey('***')).toBe('');
    expect(slugifyKey('x'.repeat(100)).length).toBe(60);
    expect(slugifyKey("a'; DROP TABLE x; --")).toMatch(/^[a-z][a-z0-9_]*$/);
  });

  it('moves an item within its bounds only', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, 0)).toEqual([3, 1, 2]);
    const same = [1, 2, 3];
    expect(moveItem(same, 1, 1)).toBe(same);
    expect(moveItem(same, 5, 0)).toBe(same);
  });

  it('numbers a new key past the ones taken', () => {
    expect(newKey('tab', [])).toBe('tab_1');
    expect(newKey('tab', ['tab_1', 'tab_2'])).toBe('tab_3');
    expect(newKey('tab', ['tab_2'])).toBe('tab_3');
  });

  it('places the fields created after the layout was saved in the last section', () => {
    const result = withUnplacedFields(layout(), ['a', 'c', 'new_one']);

    expect(result.tabs[1].sections[0].fields).toEqual(['c', 'new_one']);
    expect(result.tabs[0].sections[0].fields).toEqual(['a', 'b']);
    expect(layout().tabs[1].sections[0].fields).toEqual(['c']);
  });

  it('moves a field into a section and out of every other one', () => {
    const moved = placeField(layout(), 'a', 1, 0, 0);

    expect(moved.tabs[0].sections[0].fields).toEqual(['b']);
    expect(moved.tabs[1].sections[0].fields).toEqual(['a', 'c']);
    expect(placeField(layout(), 'a', 5, 0).tabs[0].sections[0].fields).toEqual(['b']);
  });

  it('removes a field from the layout', () => {
    expect(removeField(layout(), 'b').tabs[0].sections[0].fields).toEqual(['a']);
  });

  it('orders the definitions by the layout and skips the unknown keys', () => {
    const definitions = [definition({ key: 'c' }), definition({ key: 'a' })];

    expect(orderedFields(layout(), definitions).map((d) => d.key)).toEqual(['a', 'c']);
  });

  it('tells a dictionary key from a typed label', () => {
    expect(isDictionaryKey('CUSTOM_FIELDS.UI.default_tab')).toBe(true);
    expect(isDictionaryKey('Dati commerciali')).toBe(false);
    expect(isDictionaryKey(null)).toBe(false);
  });

  it('sends null for each stored value that was cleared', () => {
    expect(valuesToSave({ a: 1, b: 2 }, { a: 5 })).toEqual({ a: 5, b: null });
    expect(valuesToSave(null, { a: 5 })).toEqual({ a: 5 });
  });
});
