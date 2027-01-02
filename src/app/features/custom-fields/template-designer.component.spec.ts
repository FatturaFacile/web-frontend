import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { CustomFieldsApiService } from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TemplateDesignerComponent } from './template-designer.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const BLOCK_PROPS: Record<string, Record<string, unknown>> = {
  company_header: { show_logo: true },
  customer_details: { title: 'Customer', fields: ['tax_code'] },
  document_meta: { fields: ['number', 'date'] },
  line_items: { columns: ['description', 'quantity'], show_subtotal: true },
  totals: { rows: ['net', 'vat'] },
  vat_summary: {},
  pension_withholding: {},
  bank_details: { iban: true },
  swiss_qr_bill: {},
  rich_text: { html: 'Hello' },
  custom_html: { html: '<p>Own</p>' },
  divider: { thickness: 1 },
  spacer: { height: 12 },
  footer: { page_numbers: true, text: 'thanks' },
};

const BLOCK_TYPES = Object.keys(BLOCK_PROPS);

const dictionary = {
  catalogs: {
    blocks: Object.fromEntries(
      BLOCK_TYPES.map((type) => [type, { documents: ['invoice'], props: BLOCK_PROPS[type] }]),
    ),
    page_formats: ['A4', 'A5'],
    variables: { customer: ['name'], line: ['quantity'] },
  },
};

const template = {
  id: 'tpl1',
  code: 'STD',
  name: 'Standard layout',
  description: 'For invoices',
  document_type: 'invoice',
  language: 'en',
  brand: null,
  product_line: null,
  page_format: 'A4',
  orientation: 'portrait',
  margins: { top: 10 },
  fonts: {},
  palette: {},
  custom_css: null,
  is_system: false,
  is_default: true,
  blocks: [],
};

describe('TemplateDesignerComponent', () => {
  const createApi = () => ({
    getDictionary: vi.fn(() => envelope(dictionary)),
    getForm: vi.fn(() =>
      envelope({ fields: [{ key: 'po', label: 'PO number' }], layout: { tabs: [] } }),
    ),
    getTemplate: vi.fn(() => envelope(template)),
    createTemplate: vi.fn(() => envelope({ ...template, id: 'tpl9' })),
    updateTemplate: vi.fn(() => envelope(template)),
    duplicateTemplate: vi.fn(() => envelope({ ...template, id: 'copy' })),
    exportTemplate: vi.fn(() => envelope({ template: { code: 'STD' } })),
    previewTemplate: vi.fn(() => of(new Blob(['pdf']))),
  });

  let api: ReturnType<typeof createApi>;

  const render = async (
    id: string | null = null,
  ): Promise<ComponentFixture<TemplateDesignerComponent>> => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: CustomFieldsApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap(id === null ? {} : { id })) },
        },
      ],
    });
    const fixture = TestBed.createComponent(TemplateDesignerComponent);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };

  beforeEach(() => {
    api = createApi();
  });

  afterEach(() => vi.restoreAllMocks());

  it('offers the blocks and variables of the document type', async () => {
    const component = (await render()).componentInstance;

    expect(component['availableBlocks']()).toEqual(BLOCK_TYPES);
    expect(component['pageFormats']()).toEqual(['A4', 'A5']);
    expect(component['variableChoices']().map((choice) => choice.value)).toEqual([
      'customer.name',
      'line.quantity',
      'custom.po',
      'customer.custom_fields.po',
    ]);
    expect(component['visibilityFields']().map((choice) => choice.value)).not.toContain(
      'line.quantity',
    );
    expect(component['never']()).toBe(false);
  });

  it('draws every block on the canvas with its inspector', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    for (const type of BLOCK_TYPES) {
      component['add'](type as never);
    }
    await settle(fixture);
    expect(component['state']().blocks.length).toBe(BLOCK_TYPES.length);

    for (const block of component['state']().blocks) {
      component['select'](block.id);
      await settle(fixture);
      expect(component['selected']()?.type).toBe(block.type);
    }
  });

  it('edits properties, styles and visibility of a block, then removes it', async () => {
    const component = (await render()).componentInstance;

    component['add']('rich_text' as never);
    const id = component['selectedId']() as string;
    component['setProp'](id, 'html', '');
    component['insertVariable'](id, null);
    component['insertVariable'](id, 'customer.name');
    component['insertVariable'](id, 'custom.po');
    component['setStyle'](id, 'color', '#000000');
    component['setStyle'](id, 'font_size', 10);
    component['setVisibility'](id, { combinator: 'and', conditions: [] } as never);

    const block = component['selected']()!;
    expect(component['propText'](block, 'html')).toBe('{{ customer.name }} {{ custom.po }}');
    expect(component['propText'](block, 'missing')).toBe('');
    expect(component['propNumber'](block, 'missing')).toBe(0);
    expect(component['propBool'](block, 'missing')).toBe(false);
    expect(component['propList'](block, 'missing')).toEqual([]);
    expect(component['textStyle'](block, 'color')).toBe('#000000');
    expect(component['textStyle'](block, 'missing')).toBeNull();
    expect(component['numberStyle'](block, 'font_size')).toBe(10);
    expect(component['numberStyle'](block, 'color')).toBeNull();

    component['setStyle'](id, 'color', '');
    expect(component['selected']()?.style).toEqual({ font_size: 10 });
    component['remove'](id);
    expect(component['selectedId']()).toBeNull();
  });

  it('adds a dropped palette block and reorders the canvas', async () => {
    const component = (await render()).componentInstance;

    component['dropped']({
      previousContainer: { data: 'palette' },
      item: { data: 'divider' },
      currentIndex: 0,
    } as never);
    component['add']('spacer' as never);
    component['dropped']({
      previousContainer: { data: 'canvas' },
      previousIndex: 1,
      currentIndex: 0,
    } as never);

    expect(component['state']().blocks.map((block) => block.type)).toEqual(['spacer', 'divider']);
  });

  it('creates a new template and opens it', async () => {
    const component = (await render()).componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component['patch']({ name: ' Mine ', description: ' ', brand: 'Acme' });
    component['patchMargin']('top', null);
    component['patchFonts']({ size: 11 });
    component['patchPalette']({ primary: '#ff0000' });
    await component['save']();

    expect(api.createTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Mine',
        description: null,
        brand: 'Acme',
        product_line: null,
        custom_css: null,
        margins: expect.objectContaining({ top: 0 }),
      }),
    );
    expect(component['feedbackOk']()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/custom-fields/print-templates', 'tpl9'], {
      replaceUrl: true,
    });

    await component['duplicate']();
    component['exportJson']();
    expect(api.duplicateTemplate).not.toHaveBeenCalled();
    expect(api.exportTemplate).not.toHaveBeenCalled();
    component['back']();
    expect(navigate).toHaveBeenLastCalledWith(['/custom-fields/print-templates']);
  });

  it('loads a template to update, duplicate and export it', async () => {
    const fixture = await render('tpl1');
    const component = fixture.componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    expect(component['state']().name).toBe('Standard layout');
    expect(component['state']().margins).toEqual({ top: 10, right: 15, bottom: 18, left: 15 });

    await component['save']();
    expect(api.updateTemplate).toHaveBeenCalledWith('tpl1', expect.anything());
    await component['duplicate']();
    expect(navigate).toHaveBeenCalledWith(['/custom-fields/print-templates', 'copy']);
    component['exportJson']();
    expect(click).toHaveBeenCalledTimes(1);

    api.updateTemplate.mockReturnValueOnce(refused());
    await component['save']();
    expect(component['feedbackOk']()).toBe(false);
    api.duplicateTemplate.mockReturnValueOnce(refused());
    await component['duplicate']();
    api.exportTemplate.mockReturnValueOnce(refused());
    component['exportJson']();
    await settle(fixture);
    expect(component['saving']()).toBe(false);
  });

  it('reports a template that cannot be loaded', async () => {
    api.getTemplate.mockReturnValueOnce(refused());

    const component = (await render('gone')).componentInstance;

    expect(component['feedbackOk']()).toBe(false);
    expect(component['state']().id).toBeNull();
  });

  it('previews the template in the dialog and reports a failed rendering', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component['documentId'].set(' doc-1 ');
    component['refreshPreview'](true);
    await settle(fixture);
    expect(component['modalOpen']()).toBe(true);
    expect(component['previewUrl']()).not.toBeNull();
    expect(api.previewTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ document_id: 'doc-1', format: 'pdf' }),
    );

    component['documentId'].set('');
    api.previewTemplate.mockReturnValueOnce(refused());
    component['refreshPreview'](false);
    expect(component['previewing']()).toBe(false);
    expect(component['feedbackOk']()).toBe(false);
  });

  it('renders the preview again after a change while live', async () => {
    const fixture = await render();
    const component = fixture.componentInstance;

    component['live'].set(true);
    await settle(fixture);

    await vi.waitFor(() => expect(api.previewTemplate).toHaveBeenCalled(), { timeout: 4000 });
  });
});
