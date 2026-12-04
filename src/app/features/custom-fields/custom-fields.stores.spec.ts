import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { CfDefinition, CfForm, CfLayout, CustomFieldsApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CustomFieldsBuilderStore,
  CustomFieldsFormStore,
  CustomFieldsLookupStore,
  failureOf,
} from './custom-fields.stores';

const wrap = <T>(data: T) => of({ success: true, message: 'ok', data });

const refused = (errors: Record<string, string[]>, message = 'The given data was invalid.') =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { message, errors } }));

function definition(key: string, overrides: Partial<CfDefinition> = {}): CfDefinition {
  return {
    id: `id-${key}`,
    entity_type: 'customer',
    key,
    label: key,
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

const layout: CfLayout = {
  tabs: [
    {
      key: 'main',
      label: 'Main',
      sections: [
        {
          key: 'basics',
          label: null,
          collapsible: false,
          collapsed: false,
          columns: 2,
          fields: ['alpha'],
        },
      ],
    },
    {
      key: 'extra',
      label: 'Extra',
      sections: [
        {
          key: 'more',
          label: null,
          collapsible: false,
          collapsed: false,
          columns: 2,
          fields: ['beta'],
        },
      ],
    },
  ],
};

const payload = {
  label: 'A',
  config: {},
  is_required: false,
  required_rule: null,
  visibility_rule: null,
  grid_span: 12,
  show_in_grid: false,
};

describe('custom fields stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionary',
      'getForm',
      'listDefinitions',
      'getLayout',
      'createDefinition',
      'updateDefinition',
      'archiveDefinition',
      'restoreDefinition',
      'saveLayout',
      'reorderDefinitions',
    ]) {
      api[name] = vi.fn();
    }
    TestBed.configureTestingModule({
      providers: [{ provide: CustomFieldsApiService, useValue: api }],
    });
  });

  describe('failureOf', () => {
    it('reads the first field error, then the message of the API', () => {
      const withErrors = failureOf(
        new HttpErrorResponse({
          status: 422,
          error: {
            message: 'Invalid',
            errors: { 'custom_fields.tier': ['Pick one of the values.'] },
          },
        }),
      );
      const withMessage = failureOf(
        new HttpErrorResponse({ status: 500, error: { message: 'Boom' } }),
      );

      expect(withErrors).toEqual({
        ok: false,
        errors: { 'custom_fields.tier': ['Pick one of the values.'] },
        message: 'Pick one of the values.',
      });
      expect(withMessage.message).toBe('Boom');
      expect(failureOf(new Error('network')).message).toBeNull();
    });
  });

  describe('lookup', () => {
    it('loads the dictionary once and reloads on demand', async () => {
      api['getDictionary'].mockReturnValue(wrap({ catalogs: { field_types: ['text'] } }));
      const store = TestBed.inject(CustomFieldsLookupStore);

      await store.load();
      await store.load();
      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.catalogs()).toEqual({ field_types: ['text'] });

      await store.load(true);
      expect(api['getDictionary']).toHaveBeenCalledTimes(2);
    });

    it('stays not loaded when the dictionary cannot be read', async () => {
      api['getDictionary'].mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );
      const store = TestBed.inject(CustomFieldsLookupStore);

      await store.load();

      expect(store.loaded()).toBe(false);
      expect(store.catalogs()).toBeNull();
    });
  });

  describe('runtime forms', () => {
    const form: CfForm = {
      entity_type: 'customer',
      standard_fields: ['country'],
      fields: [definition('alpha'), definition('beta'), definition('gamma')],
      layout,
    };

    it('loads the form of an entity once and puts the unplaced fields in the last section', async () => {
      api['getForm'].mockReturnValue(wrap(form));
      const store = TestBed.inject(CustomFieldsFormStore);

      await store.load('customer');
      await store.load('customer');

      expect(api['getForm']).toHaveBeenCalledTimes(1);
      expect(store.forms().customer?.layout.tabs[1].sections[0].fields).toEqual(['beta', 'gamma']);
    });

    it('loads again after forgetting the entity or when forced', async () => {
      api['getForm'].mockReturnValue(wrap(form));
      const store = TestBed.inject(CustomFieldsFormStore);

      await store.load('customer');
      store.forget('customer');
      expect(store.forms().customer).toBeUndefined();

      await store.load('customer');
      await store.load('customer', true);
      expect(api['getForm']).toHaveBeenCalledTimes(3);
    });

    it('renders nothing, without failing, when the fields can not be loaded', async () => {
      api['getForm'].mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
      const store = TestBed.inject(CustomFieldsFormStore);

      await expect(store.load('invoice')).resolves.toBeUndefined();

      expect(store.forms().invoice).toBeUndefined();
      expect(store.loading().invoice).toBe(false);
    });
  });

  describe('builder', () => {
    const alpha = definition('alpha');
    const beta = definition('beta');
    const old = definition('old', { archived_at: '2027-01-01T00:00:00+00:00' });

    beforeEach(() => {
      api['listDefinitions'].mockReturnValue(wrap([alpha, beta, old]));
      api['getLayout'].mockReturnValue(wrap({ entity_type: 'customer', layout }));
    });

    it('loads the definitions of an entity, the archived ones apart', async () => {
      const store = TestBed.inject(CustomFieldsBuilderStore);

      await store.selectEntity('product');

      expect(api['listDefinitions']).toHaveBeenCalledWith('product', true);
      expect(api['getLayout']).toHaveBeenCalledWith('product');
      expect(store.active().map((d) => d.key)).toEqual(['alpha', 'beta']);
      expect(store.archived().map((d) => d.key)).toEqual(['old']);
      expect(store.layout()).toEqual(layout);
    });

    it('creates or updates a definition, forgets the runtime form and reloads', async () => {
      api['createDefinition'].mockReturnValue(wrap(alpha));
      api['updateDefinition'].mockReturnValue(wrap(alpha));
      const forms = TestBed.inject(CustomFieldsFormStore);
      const forget = vi.spyOn(forms, 'forget');
      const store = TestBed.inject(CustomFieldsBuilderStore);

      expect((await store.saveDefinition(null, payload)).ok).toBe(true);
      expect(api['createDefinition']).toHaveBeenCalledTimes(1);

      expect((await store.saveDefinition('id-alpha', payload)).ok).toBe(true);
      expect(api['updateDefinition']).toHaveBeenCalledWith('id-alpha', payload);
      expect(forget).toHaveBeenCalledTimes(2);
      expect(api['listDefinitions']).toHaveBeenCalledTimes(2);
      expect(store.saving()).toBe(false);
    });

    it('answers the errors of a refused save and does not reload', async () => {
      api['createDefinition'].mockReturnValue(refused({ key: ['The key is already used.'] }));
      const store = TestBed.inject(CustomFieldsBuilderStore);

      const outcome = await store.saveDefinition(null, payload);

      expect(outcome.ok).toBe(false);
      expect(outcome.errors).toEqual({ key: ['The key is already used.'] });
      expect(api['listDefinitions']).not.toHaveBeenCalled();
      expect(store.saving()).toBe(false);
    });

    it('archives and restores a definition', async () => {
      api['archiveDefinition'].mockReturnValue(wrap(null));
      api['restoreDefinition'].mockReturnValue(wrap(alpha));
      const store = TestBed.inject(CustomFieldsBuilderStore);

      expect((await store.archive('id-alpha')).ok).toBe(true);
      expect((await store.restore('id-old')).ok).toBe(true);
      expect(api['archiveDefinition']).toHaveBeenCalledWith('id-alpha');
      expect(api['restoreDefinition']).toHaveBeenCalledWith('id-old');
    });

    it('saves the layout, then the order of the active fields with their tab and section', async () => {
      api['saveLayout'].mockReturnValue(wrap({ entity_type: 'customer', layout }));
      api['reorderDefinitions'].mockReturnValue(wrap(null));
      const store = TestBed.inject(CustomFieldsBuilderStore);
      await store.reload();

      const outcome = await store.saveLayout(layout);

      expect(outcome.ok).toBe(true);
      expect(api['saveLayout']).toHaveBeenCalledWith('customer', layout);
      expect(api['reorderDefinitions']).toHaveBeenCalledWith('customer', [
        { id: 'id-alpha', position: 0, tab_key: 'main', section_key: 'basics' },
        { id: 'id-beta', position: 1, tab_key: 'extra', section_key: 'more' },
      ]);
    });

    it('does not call the reorder endpoint when no active field is placed', async () => {
      api['saveLayout'].mockReturnValue(wrap({ entity_type: 'customer', layout }));
      const store = TestBed.inject(CustomFieldsBuilderStore);
      await store.reload();

      await store.saveLayout({ tabs: [{ key: 'main', label: 'Main', sections: [] }] });

      expect(api['reorderDefinitions']).not.toHaveBeenCalled();
    });
  });
});
