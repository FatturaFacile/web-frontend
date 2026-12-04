import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LOCALLY_HANDLED_ERROR_STATUSES } from '@core/http/error-handling.context';
import { environment } from '@env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SelfBillingApiService } from './self-billing-api.service';

const base = `${environment.apiBaseUrl}/supplier-portal/self-billing`;

const agreement = {
  id: 'ag-1', agreement_number: 'SBA-1', supplier_id: 's-1', status: 'DRAFT', fiscal_regime: 'IT', document_type: 'TD01', source_type: 'RECEIPTS', frequency: 'MONTHLY',
  effective_from: '2028-01-01', effective_to: null, series: { prefix: 'AF', next_number: 1, year: 2028, yearly_reset: true, padding: 4 }, currency: 'EUR', document_language: null,
  supplier_fiscal_regime: null, default_vat_rate: null, default_vat_nature: null, vat_legal_reference: null, payment_terms_days: 30, payment_terms_code: null,
  acceptance: { is_accepted: false, source: null, signed_on: null, reference: null, has_document: false, accepted_at: null, accepted_ip: null },
  created_by: null, submitted_by: null, submitted_at: null, decided_by: null, decided_at: null, status_reason: null, last_period_to: null, next_run_on: null, last_run_at: null, notes: null,
};

const run = {
  id: 'run-1', agreement_id: 'ag-1', agreement_number: 'SBA-1', supplier_id: 's-1', status: 'GENERATED', trigger: 'MANUAL', fiscal_regime: 'IT', document_type: 'TD01', source_type: 'RECEIPTS',
  period_from: '2028-03-01', period_to: '2028-03-31', currency: 'EUR', document_language: 'it', document_number: 'AF2028/0001', document_date: null, line_count: 0,
  total_net: '0.00', total_tax: '0.00', total_gross: '0.00', vat_breakdown: [], payment_reference: null, payment_due_date: null,
  artifacts: { has_xml: true, has_pdf: true, xml_sha256: null, pdf_sha256: null, generation_count: 1 }, sdi: null,
  generated_at: null, issued_at: null, cancelled_at: null, cancel_reason: null, created_at: null,
};

describe('SelfBillingApiService', () => {
  let api: SelfBillingApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SelfBillingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the agreements with the filters', () => {
    api.agreements({ status: 'ACTIVE', supplierId: 's-1', fiscalRegime: 'CH', page: 2 }).subscribe();

    const request = http.expectOne((req) => req.url === `${base}/agreements`);
    expect(request.request.params.get('status')).toBe('ACTIVE');
    expect(request.request.params.get('supplier_id')).toBe('s-1');
    expect(request.request.params.get('fiscal_regime')).toBe('CH');
    request.flush({ data: [agreement] });
  });

  it('creates an agreement and replaces a draft as a whole', () => {
    const input = { supplierId: 's-1', agreementNumber: null, fiscalRegime: 'IT' as const, documentType: 'TD01' as const, sourceType: 'RECEIPTS' as const, frequency: 'MONTHLY' as const, effectiveFrom: '2028-01-01', effectiveTo: null, seriesPrefix: 'AF', seriesStartNumber: null, seriesYearlyReset: true, seriesPadding: 4, currency: 'EUR', documentLanguage: null, supplierFiscalRegime: null, defaultVatRate: null, defaultVatNature: null, vatLegalReference: null, paymentTermsDays: 30, paymentTermsCode: null, notes: null };

    api.createAgreement(input).subscribe();
    const create = http.expectOne(`${base}/agreements`);
    expect(create.request.method).toBe('POST');
    expect(create.request.body.series_prefix).toBe('AF');
    create.flush({ data: agreement });

    api.updateAgreement('ag-1', input).subscribe();
    const update = http.expectOne(`${base}/agreements/ag-1`);
    expect(update.request.method).toBe('PUT');
    update.flush({ data: agreement });

    api.deleteAgreement('ag-1').subscribe();
    const remove = http.expectOne(`${base}/agreements/ag-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('runs the workflow actions: without a body for submit, approve, resume; with a reason for the others', () => {
    api.transition('ag-1', 'approve').subscribe();
    const approve = http.expectOne(`${base}/agreements/ag-1/approve`);
    expect(approve.request.body).toEqual({});
    expect(approve.request.context.get(LOCALLY_HANDLED_ERROR_STATUSES)).toContain(409);
    approve.flush({ data: { ...agreement, status: 'ACTIVE' } });

    api.transitionWithReason('ag-1', 'suspend', ' Audit ').subscribe();
    const suspend = http.expectOne(`${base}/agreements/ag-1/suspend`);
    expect(suspend.request.body).toEqual({ reason: 'Audit' });
    suspend.flush({ data: { ...agreement, status: 'SUSPENDED' } });
  });

  it('records the acceptance as a multipart form with the signed document', () => {
    const file = new File(['pdf'], 'signed.pdf', { type: 'application/pdf' });
    api.recordAcceptance('ag-1', { signedOn: '2028-02-20', reference: ' PEC-1 ', document: file }).subscribe();

    const request = http.expectOne(`${base}/agreements/ag-1/acceptance`);
    const form = request.request.body as FormData;
    expect(form.get('signed_on')).toBe('2028-02-20');
    expect(form.get('reference')).toBe('PEC-1');
    expect((form.get('document') as File).name).toBe('signed.pdf');
    request.flush({ data: agreement });
  });

  it('asks for the unbilled sources of an agreement and for the dry run, nothing being written', () => {
    api.sources({ agreementId: 'ag-1', from: '2028-03-01', to: '2028-03-31' }).subscribe();
    const sources = http.expectOne((req) => req.url === `${base}/sources`);
    expect(sources.request.params.get('agreement_id')).toBe('ag-1');
    expect(sources.request.params.get('from')).toBe('2028-03-01');
    sources.flush({ data: [] });

    api.preview({ agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31', sourceIds: ['a'] }).subscribe();
    const preview = http.expectOne(`${base}/runs/preview`);
    expect(preview.request.body).toEqual({ agreement_id: 'ag-1', period_from: '2028-03-01', period_to: '2028-03-31', source_ids: ['a'] });
    preview.flush({ data: { agreement_id: 'ag-1', supplier_id: 's-1', period_from: '2028-03-01', period_to: '2028-03-31', currency: 'EUR', line_count: 0, items: [], total_net: '0.00', total_tax: '0.00', total_gross: '0.00', vat_breakdown: [] } });
  });

  it('creates, generates, issues, cancels a run and records the SDI outcome', () => {
    api.createRun({ agreementId: 'ag-1', periodFrom: '2028-03-01', periodTo: '2028-03-31', sourceIds: [], generate: false }).subscribe();
    const create = http.expectOne(`${base}/runs`);
    expect(create.request.body.generate).toBe(false);
    create.flush({ data: { ...run, status: 'DRAFT' } });

    api.runAction('run-1', 'generate').subscribe();
    http.expectOne(`${base}/runs/run-1/generate`).flush({ data: run });
    api.runAction('run-1', 'issue').subscribe();
    http.expectOne(`${base}/runs/run-1/issue`).flush({ data: { ...run, status: 'ISSUED' } });

    api.cancelRun('run-1', ' Wrong period ').subscribe();
    const cancel = http.expectOne(`${base}/runs/run-1/cancel`);
    expect(cancel.request.body).toEqual({ reason: 'Wrong period' });
    cancel.flush({ data: { ...run, status: 'CANCELLED' } });

    api.recordSdiOutcome('run-1', 'REJECTED', ' NS error ').subscribe();
    const outcome = http.expectOne(`${base}/runs/run-1/sdi-outcome`);
    expect(outcome.request.body).toEqual({ outcome: 'REJECTED', message: 'NS error' });
    outcome.flush({ data: run });
  });

  it('downloads the files of a run as blobs', () => {
    let size = 0;
    api.downloadRun('run-1', 'xml').subscribe((blob) => (size = blob.size));

    const request = http.expectOne(`${base}/runs/run-1/download/xml`);
    expect(request.request.responseType).toBe('blob');
    request.flush(new Blob(['<xml/>']));

    expect(size).toBe(6);
  });
});
