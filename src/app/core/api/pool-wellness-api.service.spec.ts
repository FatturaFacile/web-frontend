import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PoolWellnessApiService } from './pool-wellness-api.service';

describe('PoolWellnessApiService', () => {
  let service: PoolWellnessApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/verticals/pool-wellness`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PoolWellnessApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PoolWellnessApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const readings = { ph: 7.4 };
  const installation = {
    name: 'Villa',
    installation_type: 'RESIDENTIAL_POOL' as const,
    country: 'CH' as const,
    volume_cubic_meters: 50,
    standard_profile: 'SIA_385_9' as const,
  };
  const campaign = { campaign_type: 'OPENING' as const, from: '2028-03-01', to: '2028-03-31' };

  const cases: [string, string, string, () => Observable<unknown>][] = [
    ['getDictionary', 'GET', 'dictionary', () => service.getDictionary()],
    ['getDashboard', 'GET', 'dashboard', () => service.getDashboard()],
    ['listInstallations', 'GET', 'installations', () => service.listInstallations({ search: 'v' })],
    ['getInstallation', 'GET', 'installations/i1', () => service.getInstallation('i1')],
    ['createInstallation', 'POST', 'installations', () => service.saveInstallation(installation)],
    [
      'updateInstallation',
      'PUT',
      'installations/i1',
      () => service.saveInstallation(installation, 'i1'),
    ],
    ['deleteInstallation', 'DELETE', 'installations/i1', () => service.deleteInstallation('i1')],
    ['listAssets', 'GET', 'installations/i1/assets', () => service.listAssets('i1')],
    [
      'createAsset',
      'POST',
      'installations/i1/assets',
      () => service.createAsset('i1', { asset_type: 'PUMP', name: 'Pump' }),
    ],
    [
      'updateAsset',
      'PUT',
      'assets/a1',
      () => service.updateAsset('a1', { asset_type: 'PUMP', name: 'Pump' }),
    ],
    ['deleteAsset', 'DELETE', 'assets/a1', () => service.deleteAsset('a1')],
    ['listContracts', 'GET', 'contracts', () => service.listContracts({ status: 'ACTIVE' })],
    ['getContract', 'GET', 'contracts/c1', () => service.getContract('c1')],
    [
      'createContract',
      'POST',
      'contracts',
      () =>
        service.saveContract({
          installation_id: 'i1',
          contract_type: 'FIXED_ALL_INCLUSIVE',
          contract_tier: 'BASIC',
          status: 'DRAFT',
          season_year: 2028,
          starts_on: '2028-01-01',
          ends_on: '2028-12-31',
          price_net: 100,
          vat_rate: 22,
          currency: 'EUR',
          includes_opening: true,
          includes_winterizing: true,
          weekly_visits_count: 1,
          visit_frequency: 'WEEKLY',
          shock_treatments_included: 0,
          chemicals_included: true,
          bills_extra_consumables: false,
          notes: null,
        }),
    ],
    ['listDosingRules', 'GET', 'dosing-rules', () => service.listDosingRules()],
    [
      'updateDosingRule',
      'PUT',
      'dosing-rules/r1',
      () =>
        service.saveDosingRule(
          {
            code: 'R',
            chemical_code: 'PH_PLUS',
            product_id: null,
            product_name: null,
            concentration_percent: null,
            target: 'PH_UP',
            calculation_mode: 'PER_DELTA',
            amount_per_m3: 1,
            per_delta: 1,
            unit: 'G',
            is_active: true,
          },
          'r1',
        ),
    ],
    [
      'evaluate',
      'POST',
      'chemistry/evaluate',
      () => service.evaluate({ volume_cubic_meters: 40, readings }),
    ],
    [
      'saveLog',
      'POST',
      'chemistry/logs',
      () => service.saveLog({ installation_id: 'i1', source: 'MANUAL', readings }),
    ],
    ['listLogs', 'GET', 'chemistry/logs', () => service.listLogs({ installation_id: 'i1' })],
    [
      'ingest',
      'POST',
      'chemistry/ingest',
      () => service.ingest({ installation_id: 'i1', device: 'POOLLAB', payload: { ph: 7.2 } }),
    ],
    ['previewCampaign', 'POST', 'campaigns/preview', () => service.previewCampaign(campaign)],
    ['createCampaign', 'POST', 'campaigns', () => service.createCampaign(campaign)],
    ['getWeeklyRoute', 'GET', 'routes/weekly', () => service.getWeeklyRoute('2028-06-05')],
    ['listVisits', 'GET', 'visits', () => service.listVisits({ status: 'PLANNED' })],
    ['getVisit', 'GET', 'visits/v1', () => service.getVisit('v1')],
    ['updateVisit', 'PATCH', 'visits/v1', () => service.updateVisit('v1', { status: 'CANCELLED' })],
    [
      'completeVisit',
      'POST',
      'visits/v1/complete',
      () => service.completeVisit('v1', { checklist: [], consumables: [] }),
    ],
    ['getVisitReport', 'GET', 'visits/v1/report', () => service.getVisitReport('v1')],
    [
      'getVisitReportPrint',
      'GET',
      'visits/v1/report/print',
      () => service.getVisitReportPrint('v1'),
    ],
    [
      'getPendingBillingLines',
      'GET',
      'billing/pending-lines',
      () => service.getPendingBillingLines(),
    ],
    ['getRegister', 'GET', 'register', () => service.getRegister({ out_of_spec_only: 1 })],
    [
      'addRegisterEntry',
      'POST',
      'register/entries',
      () =>
        service.addRegisterEntry({
          installation_id: 'i1',
          entry_type: 'FILTER_BACKWASH',
          recorded_at: '2028-06-01T08:00:00Z',
        }),
    ],
    ['exportRegister', 'GET', 'register/export', () => service.exportRegister({})],
  ];

  it.each(cases)('%s calls %s %s', (_name, method, path, call) => {
    call().subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/${path}`);
    expect(request.request.method).toBe(method);
    request.flush(request.request.responseType === 'blob' ? new Blob([]) : {});
  });

  it('sends the filters as query parameters and drops the empty ones', () => {
    service
      .listInstallations({ search: 'villa', zone: '', is_active: 1, per_page: 25 })
      .subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/installations`);
    expect(request.request.params.get('search')).toBe('villa');
    expect(request.request.params.get('is_active')).toBe('1');
    expect(request.request.params.get('per_page')).toBe('25');
    expect(request.request.params.has('zone')).toBe(false);
    request.flush({});
  });

  it('passes the week and the technician of the weekly route', () => {
    service.getWeeklyRoute('2028-06-05', 't1').subscribe();

    const request = httpTesting.expectOne((req) => req.url === `${base}/routes/weekly`);
    expect(request.request.params.get('week_start')).toBe('2028-06-05');
    expect(request.request.params.get('technician_id')).toBe('t1');
    request.flush({});
  });

  it('asks for the printable report and the CSV as blobs', () => {
    service.getVisitReportPrint('v1').subscribe();
    const print = httpTesting.expectOne(`${base}/visits/v1/report/print`);
    expect(print.request.responseType).toBe('blob');
    print.flush(new Blob(['<html></html>']));

    service.exportRegister({ installation_id: 'i1' }).subscribe();
    const csv = httpTesting.expectOne((req) => req.url === `${base}/register/export`);
    expect(csv.request.responseType).toBe('blob');
    expect(csv.request.params.get('format')).toBe('csv');
    expect(csv.request.params.get('installation_id')).toBe('i1');
    csv.flush(new Blob(['a;b']));
  });

  it('sends the campaign and the evaluation in the documented shape', () => {
    service
      .previewCampaign({ ...campaign, zones: ['Nord'], contract_tiers: ['PREMIUM'] })
      .subscribe();
    const preview = httpTesting.expectOne(`${base}/campaigns/preview`);
    expect(preview.request.body).toEqual({
      campaign_type: 'OPENING',
      from: '2028-03-01',
      to: '2028-03-31',
      zones: ['Nord'],
      contract_tiers: ['PREMIUM'],
    });
    preview.flush({});

    service.evaluate({ installation_id: 'i1', readings }).subscribe();
    const evaluate = httpTesting.expectOne(`${base}/chemistry/evaluate`);
    expect(evaluate.request.body).toEqual({ installation_id: 'i1', readings: { ph: 7.4 } });
    evaluate.flush({});
  });
});
