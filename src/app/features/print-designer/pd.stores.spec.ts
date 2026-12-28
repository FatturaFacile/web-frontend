import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdTemplateDetail, PdVersionSummary, PrintDesignerApiService } from '@core';
import { PdDesignerStore, PdListStore, toWritePayload } from './pd.stores';

const detail = (overrides: Partial<PdTemplateDetail> = {}): PdTemplateDetail => ({
  id: 't-1',
  name: 'Swiss invoice',
  description: null,
  document_type: 'invoice',
  page_size: 'a4',
  custom_width_mm: null,
  custom_height_mm: null,
  orientation: 'portrait',
  letterhead_profile_id: null,
  is_default_for_tenant: false,
  is_active: true,
  is_system: false,
  version_number: 3,
  updated_at: '2027-01-01T00:00:00Z',
  layout_schema_json: { schema_version: 1, elements: [] },
  css_print_styles: null,
  created_by: null,
  updated_by: null,
  created_at: '2027-01-01T00:00:00Z',
  compliance: { six_certified: false, fattura_pa_compliant: false },
  protected_zones: [],
  versions: [],
  ...overrides,
});

const version = (versionNumber: number): PdVersionSummary => ({
  id: `v-${versionNumber}`,
  version_number: versionNumber,
  change_summary: null,
  created_by: null,
  created_at: '2027-01-01T00:00:00Z',
});

describe('PdDesignerStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof PdDesignerStore>;

  beforeEach(() => {
    api = {};
    for (const method of [
      'getTemplate',
      'createTemplate',
      'updateTemplate',
      'validate',
      'rollback',
      'preview',
      'listVersions',
      'getBindingFields',
    ]) {
      api[method] = vi.fn();
    }
    TestBed.configureTestingModule({
      providers: [PdDesignerStore, { provide: PrintDesignerApiService, useValue: api }],
    });
    store = TestBed.inject(PdDesignerStore);
  });

  it('loads a template into the draft with its zones and versions', async () => {
    api['getTemplate'].mockReturnValue(
      of({ data: detail({ versions: [version(3), version(2)] }) }),
    );

    await store.load('t-1');

    expect(store.templateId()).toBe('t-1');
    expect(store.versionNumber()).toBe(3);
    expect(store.versions()).toHaveLength(2);
    expect(store.dirty()).toBe(false);
  });

  it('adds an element dropped on free space and marks the draft as changed', () => {
    const added = store.dropElement('text', 20, 30);

    expect(added).toBe(true);
    expect(store.draft().elements).toHaveLength(1);
    expect(store.selected()?.type).toBe('text');
    expect(store.dirty()).toBe(true);
  });

  it('refuses a drop inside the locked Swiss zone and says why', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    const before = store.draft().elements.length;

    const added = store.dropElement('text', 20, 250);

    expect(added).toBe(false);
    expect(store.draft().elements).toHaveLength(before);
    expect(store.placementRefusal()).toBe('locked_zone');
  });

  it('adds the locked QR bill element with the zone and removes it with the zone', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    const bill = store.draft().elements.find((el) => el.type === 'swiss_qr_bill');
    expect(bill).toMatchObject({ y: 192, height: 105 });

    store.removeElement(bill?.id ?? '');
    expect(store.draft().elements.some((el) => el.type === 'swiss_qr_bill')).toBe(true);

    store.setZone('swiss_qr_bill_bottom_105mm', false);
    expect(store.draft().elements.some((el) => el.type === 'swiss_qr_bill')).toBe(false);
  });

  it('stops a moved element above the locked zone and never moves the QR bill', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    store.dropElement('text', 20, 20);
    const id = store.selected()?.id ?? '';

    store.moveElement(id, 20, 280);
    expect(store.selected()?.y).toBeLessThanOrEqual(192 - (store.selected()?.height ?? 0));

    const bill = store.draft().elements.find((el) => el.type === 'swiss_qr_bill');
    store.moveElement(bill?.id ?? '', 0, 10);
    expect(store.draft().elements.find((el) => el.id === bill?.id)?.y).toBe(192);
  });

  it('toggles the scissors line on the zone and on the QR bill element', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);

    store.setScissors(false);

    expect(store.swissZone()?.perforation_scissors_line_enabled).toBe(false);
    expect(
      store.draft().elements.find((el) => el.type === 'swiss_qr_bill')?.qr_bill
        ?.perforation_scissors_line,
    ).toBe(false);
  });

  it('saves a new template through create and keeps the id', async () => {
    store.setMeta({ name: 'New invoice' });
    api['createTemplate'].mockReturnValue(
      of({ data: detail({ id: 't-9', name: 'New invoice', version_number: 1 }) }),
    );

    const id = await store.save('first draft');

    expect(id).toBe('t-9');
    expect(api['createTemplate']).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'New invoice', change_summary: 'first draft' }),
    );
    expect(store.templateId()).toBe('t-9');
    expect(store.dirty()).toBe(false);
  });

  it('keeps the violations of a 422 refusal with their millimetre coordinates', async () => {
    store.setMeta({ name: 'Bad' });
    const violation = {
      code: 'qr_bill_zone_intrusion',
      severity: 'error',
      message_key: 'PRINTD.VIOLATION.qr_bill_zone_intrusion',
      message: 'x',
      params: {},
      bottom: 215,
      limit: 192,
    };
    api['createTemplate'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { violations: [violation] } })),
    );

    expect(await store.save()).toBeNull();

    expect(store.violations()).toEqual([violation]);
    expect(store.saving()).toBe(false);
  });

  it('rolls back through the API and shows the restored content as the current version', async () => {
    api['getTemplate'].mockReturnValue(of({ data: detail() }));
    await store.load('t-1');
    api['rollback'].mockReturnValue(
      of({
        data: detail({
          version_number: 4,
          layout_schema_json: {
            schema_version: 1,
            elements: [{ id: 'e-1', type: 'text', x: 10, y: 10, width: 20, height: 5, z_index: 1 }],
          },
          versions: [version(4), version(3)],
        }),
      }),
    );

    const done = await store.rollback(2);

    expect(done).toBe(true);
    expect(api['rollback']).toHaveBeenCalledWith('t-1', 2);
    expect(store.versionNumber()).toBe(4);
    expect(store.draft().elements).toHaveLength(1);
    expect(store.dirty()).toBe(false);
  });

  it('does not roll back a template that was never saved', async () => {
    expect(await store.rollback(1)).toBe(false);
    expect(api['rollback']).not.toHaveBeenCalled();
  });

  it('previews in the chosen language and sends the unsaved draft only when it changed', async () => {
    api['getTemplate'].mockReturnValue(of({ data: detail() }));
    await store.load('t-1');
    api['preview'].mockReturnValue(
      of({
        data: {
          format: 'pdf',
          mime_type: 'application/pdf',
          filename: 'a.pdf',
          language: 'de',
          encoding: 'base64',
          content: '',
          page_count: 1,
          formats: { currency: '', date: '', number: '' },
        },
      }),
    );
    store.setPreviewLanguage('de');

    await store.runPreview({ document_id: 'inv-1' });
    expect(api['preview']).toHaveBeenLastCalledWith('t-1', {
      document_id: 'inv-1',
      language: 'de',
      draft: undefined,
    });
    expect(store.preview()?.page_count).toBe(1);

    store.dropElement('text', 10, 10);
    await store.runPreview();
    const request = api['preview'].mock.calls.at(-1)?.[1] as {
      draft?: { layout_schema_json: unknown };
    };
    expect(request.draft?.layout_schema_json).toBeDefined();
  });

  it('asks to save first when the template has no id', async () => {
    await store.runPreview();

    expect(api['preview']).not.toHaveBeenCalled();
    expect(store.feedback()?.key).toBe('PRINTD.UI.preview.saveFirst');
  });

  it('builds the write payload with the zones of the draft', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    store.setMeta({ name: 'X' });

    const payload = toWritePayload(store.draft());

    expect(payload.protected_zones).toEqual([
      {
        zone_type: 'swiss_qr_bill_bottom_105mm',
        perforation_scissors_line_enabled: true,
        enforced_font_family: 'Liberation Sans',
        is_locked: true,
      },
    ]);
    expect(payload.layout_schema_json.schema_version).toBe(1);
  });
});

describe('PdListStore', () => {
  it('loads a page of templates and removes a deleted one from the list', async () => {
    const api = {
      listTemplates: vi.fn().mockReturnValue(
        of({
          data: [
            { id: 'a', document_type: 'invoice', is_default_for_tenant: false },
            { id: 'b', document_type: 'invoice', is_default_for_tenant: true },
          ],
          meta: { current_page: 1, last_page: 1, per_page: 25, total: 2 },
        }),
      ),
      deleteTemplate: vi.fn().mockReturnValue(of({ data: null })),
      setDefault: vi.fn().mockReturnValue(of({ data: { id: 'a', document_type: 'invoice' } })),
    };
    TestBed.configureTestingModule({
      providers: [PdListStore, { provide: PrintDesignerApiService, useValue: api }],
    });
    const store = TestBed.inject(PdListStore);

    await store.load({});
    expect(store.items()).toHaveLength(2);
    expect(store.meta().total).toBe(2);

    await store.makeDefault('a');
    expect(store.items().find((item) => item.id === 'a')?.is_default_for_tenant).toBe(true);
    expect(store.items().find((item) => item.id === 'b')?.is_default_for_tenant).toBe(false);

    await store.remove('b');
    expect(store.items().map((item) => item.id)).toEqual(['a']);
  });

  it('duplicates a template and reads the page again', async () => {
    const api = {
      listTemplates: vi.fn().mockReturnValue(of({ data: [{ id: 'a' }, { id: 'copy' }] })),
      duplicateTemplate: vi.fn().mockReturnValue(of({ data: { id: 'copy' } })),
    };
    TestBed.configureTestingModule({
      providers: [PdListStore, { provide: PrintDesignerApiService, useValue: api }],
    });
    const store = TestBed.inject(PdListStore);

    await store.duplicate('a');

    expect(api.duplicateTemplate).toHaveBeenCalledWith('a');
    expect(store.items().map((item) => item.id)).toEqual(['a', 'copy']);
  });
});
