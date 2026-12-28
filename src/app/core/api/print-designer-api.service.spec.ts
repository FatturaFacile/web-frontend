import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { PdTemplateWrite } from '../models';
import { PrintDesignerApiService } from './print-designer-api.service';

describe('PrintDesignerApiService', () => {
  let service: PrintDesignerApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/print-templates`;

  const payload: PdTemplateWrite = {
    name: 'Swiss invoice',
    document_type: 'invoice',
    page_size: 'a4',
    orientation: 'portrait',
    layout_schema_json: { schema_version: 1, elements: [] },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PrintDesignerApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PrintDesignerApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('lists the templates with the filters as query parameters and drops the empty ones', () => {
    service.listTemplates({ document_type: 'invoice', search: '', page: 2 }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === base);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('document_type')).toBe('invoice');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('search')).toBe(false);
    request.flush({ data: [] });
  });

  it('creates, updates, deletes and makes a template the default', () => {
    service.createTemplate(payload).subscribe();
    const create = httpTesting.expectOne(base);
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual(payload);
    create.flush({ data: {} });

    service.updateTemplate('t-1', payload).subscribe();
    const update = httpTesting.expectOne(`${base}/t-1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.setDefault('t-1').subscribe();
    const standard = httpTesting.expectOne(`${base}/t-1/set-default`);
    expect(standard.request.method).toBe('POST');
    standard.flush({ data: {} });

    service.duplicateTemplate('t-1').subscribe();
    const copy = httpTesting.expectOne(`${base}/t-1/duplicate`);
    expect(copy.request.method).toBe('POST');
    copy.flush({ data: {} });

    service.deleteTemplate('t-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/t-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ data: null });
  });

  it('validates a draft without storing it and reads the binding field tree of a document type', () => {
    service.validate(payload).subscribe();
    const validate = httpTesting.expectOne(`${base}/validate`);
    expect(validate.request.method).toBe('POST');
    validate.flush({ data: { valid: true, violations: [], warnings: [], compliance: {} } });

    service.getBindingFields('invoice').subscribe();
    const fields = httpTesting.expectOne((req) => req.url === `${base}/binding-fields`);
    expect(fields.request.params.get('document_type')).toBe('invoice');
    fields.flush({ data: [] });
  });

  it('reads the versions and rolls a template back to one of them', () => {
    service.listVersions('t-1').subscribe();
    httpTesting.expectOne(`${base}/t-1/versions`).flush({ data: [] });

    service.getVersion('t-1', 3).subscribe();
    httpTesting.expectOne(`${base}/t-1/versions/3`).flush({ data: {} });

    service.rollback('t-1', 3, 'undo the footer change').subscribe();
    const rollback = httpTesting.expectOne(`${base}/t-1/versions/3/rollback`);
    expect(rollback.request.method).toBe('POST');
    expect(rollback.request.body).toEqual({ change_summary: 'undo the footer change' });
    rollback.flush({ data: {} });

    service.rollback('t-1', 2).subscribe();
    const bare = httpTesting.expectOne(`${base}/t-1/versions/2/rollback`);
    expect(bare.request.body).toEqual({});
    bare.flush({ data: {} });
  });

  it('renders a preview of the stored template and looks up the real documents', () => {
    service.preview('t-1', { document_id: 'inv-1', language: 'de', format: 'pdf' }).subscribe();
    const preview = httpTesting.expectOne(`${base}/t-1/preview`);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual({ document_id: 'inv-1', language: 'de', format: 'pdf' });
    preview.flush({ data: {} });

    service.lookupDocuments('delivery_note_ddt', 'DDT-1').subscribe();
    const lookup = httpTesting.expectOne((req) => req.url === `${base}/documents/lookup`);
    expect(lookup.request.params.get('document_type')).toBe('delivery_note_ddt');
    expect(lookup.request.params.get('search')).toBe('DDT-1');
    lookup.flush({ data: [] });
  });

  it('manages the letterhead profiles under their own path', () => {
    service.listLetterheads().subscribe();
    httpTesting.expectOne(`${base}/letterhead-profiles`).flush({ data: [] });

    service.createLetterhead({ brand_name: 'Alfa' }).subscribe();
    const create = httpTesting.expectOne(`${base}/letterhead-profiles`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });

    service.updateLetterhead('l-1', { brand_name: 'Beta' }).subscribe();
    const update = httpTesting.expectOne(`${base}/letterhead-profiles/l-1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: {} });

    service.deleteLetterhead('l-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/letterhead-profiles/l-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush({ data: null });
  });
});
