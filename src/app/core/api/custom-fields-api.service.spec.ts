import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { beforeEach, describe, expect, it } from 'vitest';
import { CfGridFilter, CfTemplateEnvelope } from '../models';
import {
  customFieldFilterRecord,
  customFieldQuery,
  CustomFieldsApiService,
} from './custom-fields-api.service';

describe('CustomFieldsApiService', () => {
  let service: CustomFieldsApiService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/custom-fields`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [CustomFieldsApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CustomFieldsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  it('loads the dictionary and the runtime form of an entity', () => {
    service.getDictionary().subscribe();
    http.expectOne(`${base}/dictionary`).flush({ success: true, message: '', data: {} });

    service.getForm('customer').subscribe();
    const request = http.expectOne(`${base}/forms/customer`);
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, message: '', data: {} });
  });

  it('evaluates a formula on the server with the entity and the context', () => {
    service.evaluateFormula('invoice', 'total_net * 2', { total_net: 5 }).subscribe();

    const request = http.expectOne(`${base}/formula/evaluate`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      entity_type: 'invoice',
      expression: 'total_net * 2',
      context: { total_net: 5 },
    });
    request.flush({ success: true, message: '', data: { result: 10, variables: ['total_net'] } });
  });

  it('searches the records a reference can point to', () => {
    service.searchReferences('customer', 'Zeta', 5).subscribe();

    const request = http.expectOne((candidate) => candidate.url === `${base}/references/customer`);
    expect(request.request.params.get('q')).toBe('Zeta');
    expect(request.request.params.get('limit')).toBe('5');
    request.flush({ success: true, message: '', data: [] });
  });

  it('lists the definitions of an entity, archived ones on demand', () => {
    service.listDefinitions('product', true).subscribe();

    const request = http.expectOne((candidate) => candidate.url === `${base}/definitions`);
    expect(request.request.params.get('entity_type')).toBe('product');
    expect(request.request.params.get('with_archived')).toBe('1');
    request.flush({ success: true, message: '', data: [] });

    service.listDefinitions(null).subscribe();
    const all = http.expectOne((candidate) => candidate.url === `${base}/definitions`);
    expect(all.request.params.has('entity_type')).toBe(false);
    expect(all.request.params.has('with_archived')).toBe(false);
    all.flush({ success: true, message: '', data: [] });
  });

  it('creates, updates, archives and restores a definition', () => {
    const payload = {
      entity_type: 'customer' as const,
      key: 'tier',
      label: 'Tier',
      type: 'text' as const,
      config: {},
      is_required: false,
      required_rule: null,
      visibility_rule: null,
      grid_span: 12,
      show_in_grid: false,
    };

    service.createDefinition(payload).subscribe();
    expect(http.expectOne(`${base}/definitions`).request.method).toBe('POST');

    service
      .updateDefinition('d-1', {
        label: 'Tier',
        config: {},
        is_required: false,
        required_rule: null,
        visibility_rule: null,
        grid_span: 12,
        show_in_grid: false,
      })
      .subscribe();
    expect(http.expectOne(`${base}/definitions/d-1`).request.method).toBe('PUT');

    service.archiveDefinition('d-1').subscribe();
    expect(http.expectOne(`${base}/definitions/d-1`).request.method).toBe('DELETE');

    service.restoreDefinition('d-1').subscribe();
    expect(http.expectOne(`${base}/definitions/d-1/restore`).request.method).toBe('POST');
  });

  it('saves the layout and the order of the fields', () => {
    const layout = { tabs: [{ key: 'main', label: 'Main', sections: [] }] };

    service.saveLayout('customer', layout).subscribe();
    const save = http.expectOne(`${base}/layouts/customer`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ layout });

    service
      .reorderDefinitions('customer', [
        { id: 'd-1', position: 0, tab_key: 'main', section_key: 'basics' },
      ])
      .subscribe();
    const reorder = http.expectOne(`${base}/definitions/reorder`);
    expect(reorder.request.body).toEqual({
      entity_type: 'customer',
      items: [{ id: 'd-1', position: 0, tab_key: 'main', section_key: 'basics' }],
    });
  });

  it('reads and writes the custom values of a record', () => {
    service.getRecordValues('quote', 'q-1').subscribe();
    expect(http.expectOne(`${base}/records/quote/q-1`).request.method).toBe('GET');

    service.saveRecordValues('quote', 'q-1', { tier: 'gold' }).subscribe();
    const save = http.expectOne(`${base}/records/quote/q-1`);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({ custom_fields: { tier: 'gold' } });
  });

  it('exports the list as a blob with the columns, the custom field filters and the sort', () => {
    const filters: CfGridFilter[] = [{ key: 'score', operator: 'gte', value: '10' }];

    service
      .exportRecords('customer', 'xlsx', ['company_name', 'cf.score'], filters, '-score')
      .subscribe();

    const request = http.expectOne((candidate) => candidate.url === `${base}/export/customer`);
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('format')).toBe('xlsx');
    expect(request.request.params.get('columns[0]')).toBe('company_name');
    expect(request.request.params.get('columns[1]')).toBe('cf.score');
    expect(request.request.params.get('cf_filter[score]')).toBe('gte:10');
    expect(request.request.params.get('cf_sort')).toBe('-score');
    request.flush(new Blob(['a,b']));
  });

  it('manages the print templates', () => {
    service.listTemplates('invoice').subscribe();
    const list = http.expectOne((candidate) => candidate.url === `${base}/print-templates`);
    expect(list.request.params.get('document_type')).toBe('invoice');
    list.flush({ success: true, message: '', data: [] });

    service.duplicateTemplate('t-1').subscribe();
    expect(http.expectOne(`${base}/print-templates/t-1/duplicate`).request.method).toBe('POST');

    service.setDefaultTemplate('t-1').subscribe();
    expect(http.expectOne(`${base}/print-templates/t-1/default`).request.method).toBe('POST');

    service.deleteTemplate('t-1').subscribe();
    expect(http.expectOne(`${base}/print-templates/t-1`).request.method).toBe('DELETE');
  });

  it('exports and imports a template with the conflict strategy', () => {
    service.exportTemplate('t-1').subscribe();
    expect(http.expectOne(`${base}/print-templates/t-1/export`).request.method).toBe('GET');

    const envelope = {
      format: 'fatturafacile.print-template',
      schema_version: 1,
    } as unknown as CfTemplateEnvelope;
    service.importTemplate(envelope, 'replace').subscribe();
    const request = http.expectOne(`${base}/print-templates/import`);
    expect(request.request.body).toEqual({ envelope, strategy: 'replace' });
  });

  it('previews a template as a pdf blob and picks the pdf and the template of a document', () => {
    service.previewTemplate({ document_type: 'invoice', template_id: 't-1' }).subscribe();
    const preview = http.expectOne(`${base}/print-templates/preview`);
    expect(preview.request.responseType).toBe('blob');
    expect(preview.request.method).toBe('POST');

    service.documentPdf('invoice', 'i-1', 't-2').subscribe();
    const pdf = http.expectOne(
      (candidate) => candidate.url === `${base}/documents/invoice/i-1/pdf`,
    );
    expect(pdf.request.params.get('template_id')).toBe('t-2');

    service.assignTemplate('quote', 'q-1', null).subscribe();
    const assign = http.expectOne(`${base}/documents/quote/q-1/template`);
    expect(assign.request.method).toBe('PUT');
    expect(assign.request.body).toEqual({ print_template_id: null });
  });
});

describe('custom field filter helpers', () => {
  const filters: CfGridFilter[] = [
    { key: 'score', operator: 'gte', value: '10' },
    { key: 'region', operator: 'empty', value: '' },
    { key: 'tier', operator: 'eq', value: '' },
    { key: '', operator: 'eq', value: 'x' },
  ];

  it('writes the filters with a value, or an empty operator, as operator:value and skips the others', () => {
    expect(customFieldFilterRecord(filters)).toEqual({ score: 'gte:10', region: 'empty:' });
  });

  it('writes the same filters and the sort as query params', () => {
    const params = customFieldQuery(filters, 'score');

    expect(params.get('cf_filter[score]')).toBe('gte:10');
    expect(params.get('cf_filter[region]')).toBe('empty:');
    expect(params.has('cf_filter[tier]')).toBe(false);
    expect(params.get('cf_sort')).toBe('score');
    expect(customFieldQuery([]).keys()).toEqual([]);
  });
});
