import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { IntellectualPropertyApiService } from './intellectual-property-api.service';

describe('IntellectualPropertyApiService', () => {
  let service: IntellectualPropertyApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/ip`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [IntellectualPropertyApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(IntellectualPropertyApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the dictionary, the dashboard, the coverage map and the traceability matrix', () => {
    service.getDictionary().subscribe();
    httpTesting.expectOne(`${base}/dictionary`).flush({ data: {} });
    service.getDashboard().subscribe();
    httpTesting.expectOne(`${base}/dashboard`).flush({ data: {} });
    service.getCoverageMap().subscribe();
    httpTesting.expectOne(`${base}/coverage-map`).flush({ data: [] });
    service.getTraceability().subscribe();
    httpTesting.expectOne(`${base}/traceability`).flush({ data: [] });
  });

  it('filters the families and drops the empty filters', () => {
    service.listFamilies({ ip_type: 'PATENT', status: null, q: '', page: 2 }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/families`);

    expect(request.request.params.get('ip_type')).toBe('PATENT');
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('status')).toBe(false);
    expect(request.request.params.has('q')).toBe(false);
    request.flush({ data: [], meta: {} });
  });

  it('links the products, reads the timeline and creates a filing under the family', () => {
    service.linkProducts('f-1', ['A', 'B']).subscribe();
    const link = httpTesting.expectOne(`${base}/families/f-1/products`);
    expect(link.request.method).toBe('PUT');
    expect(link.request.body).toEqual({ product_skus: ['A', 'B'] });
    link.flush({ data: {} });

    service.getTimeline('f-1').subscribe();
    httpTesting.expectOne(`${base}/families/f-1/timeline`).flush({ data: [] });

    service
      .createFiling('f-1', {
        jurisdiction_office: 'EPO',
        country_code: 'EP',
        application_number: 'EP1',
        filing_date: '2026-01-01',
      })
      .subscribe();
    const create = httpTesting.expectOne(`${base}/families/f-1/filings`);
    expect(create.request.method).toBe('POST');
    create.flush({ data: {} });
  });

  it('links and unlinks the asset of a filing', () => {
    service.linkAsset('fi-1', null).subscribe();
    const request = httpTesting.expectOne(`${base}/filings/fi-1/asset`);

    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ intangible_asset_id: null });
    request.flush({ data: {} });
  });

  it('reads the annuity ledger of a family, pays and waives', () => {
    service.listAnnuities({ family_id: 'f-1', status: 'DUE_SOON' }).subscribe();
    const list = httpTesting.expectOne((req) => req.url === `${base}/annuities`);
    expect(list.request.params.get('family_id')).toBe('f-1');
    expect(list.request.params.get('status')).toBe('DUE_SOON');
    list.flush({ data: [] });

    service.payAnnuity('a-1', { paid_date: '2026-12-01', expense_invoice_id: null }).subscribe();
    const pay = httpTesting.expectOne(`${base}/annuities/a-1/pay`);
    expect(pay.request.body).toEqual({ paid_date: '2026-12-01', expense_invoice_id: null });
    pay.flush({ data: {} });

    service.waiveAnnuity('a-1').subscribe();
    httpTesting.expectOne(`${base}/annuities/a-1/waive`).flush({ data: {} });
  });

  it('previews and saves the inventor awards', () => {
    const payload = {
      legal_regime: 'CH_ART_332_CO' as const,
      invention_category: 'SERVICE_INVENTION' as const,
      patent_value: 1000,
      contribution_percentage: 50,
    };
    service.previewAward(payload).subscribe();
    httpTesting.expectOne(`${base}/awards/preview`).flush({ data: {} });
    service.createAward('f-1', payload).subscribe();
    httpTesting.expectOne(`${base}/families/f-1/awards`).flush({ data: {} });
    service.payAward('w-1', '2026-12-01').subscribe();
    expect(httpTesting.expectOne(`${base}/awards/w-1/pay`).request.body).toEqual({
      paid_date: '2026-12-01',
    });
  });

  it('changes the status of an agreement', () => {
    service.changeAgreementStatus('ag-1', 'ACTIVE').subscribe();
    const request = httpTesting.expectOne(`${base}/agreements/ag-1/status`);

    expect(request.request.body).toEqual({ status: 'ACTIVE' });
    request.flush({ data: {} });
  });

  it('simulates, saves, confirms, disputes, settles and deletes a statement', () => {
    const payload = { agreement_id: 'ag-1', period_start: '2026-10-01', period_end: '2026-12-31' };
    service.previewStatement(payload).subscribe();
    httpTesting.expectOne(`${base}/statements/preview`).flush({ data: {} });
    service.saveStatement(payload).subscribe();
    httpTesting.expectOne(`${base}/statements`).flush({ data: {} });
    service.confirmStatement('s-1').subscribe();
    httpTesting.expectOne(`${base}/statements/s-1/confirm`).flush({ data: {} });
    service.disputeStatement('s-1').subscribe();
    httpTesting.expectOne(`${base}/statements/s-1/dispute`).flush({ data: {} });
    service.settleStatement('s-1').subscribe();
    httpTesting.expectOne(`${base}/statements/s-1/settle`).flush({ data: {} });
    service.deleteStatement('s-1').subscribe();
    expect(httpTesting.expectOne(`${base}/statements/s-1`).request.method).toBe('DELETE');
  });

  it('computes and saves the Patent Box and drives the dossier', () => {
    const payload = {
      ip_family_id: 'f-1',
      fiscal_year: 2025,
      tax_regime: 'CH_LAID_ART_24A_CANTONAL' as const,
    };
    service.computePatentBox(payload).subscribe();
    httpTesting.expectOne(`${base}/patent-box/compute`).flush({ data: {} });
    service.saveLedger(payload).subscribe();
    httpTesting.expectOne(`${base}/patent-box/ledgers`).flush({ data: {} });

    service.generateDossier('l-1', true).subscribe();
    expect(httpTesting.expectOne(`${base}/patent-box/ledgers/l-1/dossier`).request.body).toEqual({
      seal: true,
    });
    service.sealDossier('l-1').subscribe();
    httpTesting.expectOne(`${base}/patent-box/ledgers/l-1/seal`).flush({ data: {} });
    service.verifyDossier('l-1').subscribe();
    const verify = httpTesting.expectOne(`${base}/patent-box/ledgers/l-1/verify`);
    expect(verify.request.method).toBe('GET');
    verify.flush({ data: {} });
  });
});
