import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EsgDisclosureReport, EsgEntryRequest, EsgUtilityBillRequest } from '../models';
import { EsgApiService } from './esg-api.service';

describe('EsgApiService', () => {
  let service: EsgApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [EsgApiService, provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(EsgApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads the footprint and runs the automatic calculation of a period', () => {
    service.getFootprint('per-1').subscribe();
    httpMock.expectOne((request) => request.method === 'GET' && request.url.endsWith('/sustainability/periods/per-1/footprint')).flush({ data: {} });

    service.autoCalculate('per-1').subscribe();
    const calculate = httpMock.expectOne((request) => request.method === 'POST' && request.url.endsWith('/sustainability/periods/per-1/auto-calculate'));
    expect(calculate.request.body).toEqual({});
    calculate.flush({ data: {} });
  });

  it('moves a period through the verify and publish workflow', () => {
    service.verifyPeriod('per-1').subscribe();
    httpMock.expectOne((request) => request.method === 'POST' && request.url.endsWith('/periods/per-1/verify')).flush({ data: {} });

    service.publishPeriod('per-1').subscribe();
    httpMock.expectOne((request) => request.method === 'POST' && request.url.endsWith('/periods/per-1/publish')).flush({ data: {} });
  });

  it('lists the periods of a legal entity and the legal entities', () => {
    service.getPeriods('ent-1').subscribe();
    const periods = httpMock.expectOne((request) => request.url.endsWith('/sustainability/periods'));
    expect(periods.request.params.get('legal_entity_id')).toBe('ent-1');
    expect(periods.request.params.get('per_page')).toBe('100');
    periods.flush({ data: [] });

    service.getPeriods().subscribe();
    const all = httpMock.expectOne((request) => request.url.endsWith('/sustainability/periods'));
    expect(all.request.params.has('legal_entity_id')).toBe(false);
    all.flush({ data: [] });

    service.getLegalEntities().subscribe();
    httpMock.expectOne((request) => request.url.endsWith('/corporate-group/companies')).flush({ data: [] });
  });

  it('sends the filters of the ledger as query parameters and booleans as 0/1', () => {
    service.getEntries('per-1', { scope: 2, is_verified: true, search: 'BOL', sort: 'co2e_kg', direction: 'desc', page: 2, per_page: 15 }).subscribe();

    const request = httpMock.expectOne((candidate) => candidate.url.endsWith('/periods/per-1/emission-entries'));
    expect(request.request.params.get('scope')).toBe('2');
    expect(request.request.params.get('is_verified')).toBe('1');
    expect(request.request.params.get('search')).toBe('BOL');
    expect(request.request.params.get('sort')).toBe('co2e_kg');
    expect(request.request.params.get('page')).toBe('2');
    request.flush({ data: [] });
  });

  it('creates a manual entry, toggles the verification and loads the audit detail', () => {
    const payload: EsgEntryRequest = { activity_type: 'electricity_grid', activity_date: '2027-03-31', quantity: '10000', unit: 'kWh', renewable_certificate: true };
    service.createEntry('per-1', payload).subscribe();
    const create = httpMock.expectOne((request) => request.method === 'POST' && request.url.endsWith('/periods/per-1/emission-entries'));
    expect(create.request.body).toEqual(payload);
    create.flush({ data: {} });

    service.setEntryVerified('ent-1', true).subscribe();
    httpMock.expectOne((request) => request.url.endsWith('/emission-entries/ent-1/verify')).flush({ data: {} });
    service.setEntryVerified('ent-1', false).subscribe();
    httpMock.expectOne((request) => request.url.endsWith('/emission-entries/ent-1/unverify')).flush({ data: {} });
    service.getEntry('ent-1').subscribe();
    httpMock.expectOne((request) => request.method === 'GET' && request.url.endsWith('/emission-entries/ent-1')).flush({ data: {} });
  });

  it('imports an OCR utility bill', () => {
    const bill: EsgUtilityBillRequest = {
      supplier_name: 'Axpo',
      billing_period_start: '2027-01-01',
      billing_period_end: '2027-03-31',
      energy_type: 'electricity',
      quantity: '12000',
      unit: 'kWh',
      guarantee_of_origin: true,
    };
    service.importUtilityBill('per-1', bill).subscribe();

    const request = httpMock.expectOne((candidate) => candidate.method === 'POST' && candidate.url.endsWith('/periods/per-1/utility-bills'));
    expect(request.request.body).toEqual(bill);
    request.flush({ data: [] });
  });

  it('syncs and overrides the social and governance metrics', () => {
    service.getSocialGovernance('per-1').subscribe();
    httpMock.expectOne((request) => request.method === 'GET' && request.url.endsWith('/periods/per-1/social-governance')).flush({ data: null });
    service.syncSocialGovernance('per-1').subscribe();
    httpMock.expectOne((request) => request.url.endsWith('/social-governance/sync')).flush({ data: {} });
    service.overrideSocialGovernance('per-1', { reason: 'Board register', board_female_percent: '40' }).subscribe();
    const override = httpMock.expectOne((request) => request.url.endsWith('/social-governance/override'));
    expect(override.request.body).toEqual({ reason: 'Board register', board_female_percent: '40' });
    override.flush({ data: {} });
  });

  it('searches the factor library of the official databases', () => {
    service.getLibrary({ source_database: 'BAFU_FOEN_CH', region: 'CH', scope: 2, source_year: 2024 }).subscribe();

    const request = httpMock.expectOne((candidate) => candidate.url.endsWith('/sustainability/factors'));
    expect(request.request.params.get('source_database')).toBe('BAFU_FOEN_CH');
    expect(request.request.params.get('latest_only')).toBe('1');
    expect(request.request.params.get('is_active')).toBe('1');
    request.flush({ data: [] });

    service.installOfficialLibrary().subscribe();
    httpMock.expectOne((candidate) => candidate.method === 'POST' && candidate.url.endsWith('/factors/install-library')).flush({ created: 3 });
  });

  it('generates, lists and downloads the disclosure reports', () => {
    const report = { id: 'rep-1', file_name: 'esg.pdf' } as EsgDisclosureReport;
    service.generateReport('per-1', { standard: 'EU_CSRD_ESRS', format: 'XBRL' }).subscribe();
    const generate = httpMock.expectOne((request) => request.method === 'POST' && request.url.endsWith('/periods/per-1/reports'));
    expect(generate.request.body).toEqual({ standard: 'EU_CSRD_ESRS', format: 'XBRL' });
    generate.flush({ data: report });

    service.getReports('per-1').subscribe();
    httpMock.expectOne((request) => request.method === 'GET' && request.url.endsWith('/periods/per-1/reports')).flush({ data: [report] });

    service.downloadReport(report).subscribe();
    const download = httpMock.expectOne((request) => request.url.endsWith('/reports/rep-1/download'));
    expect(download.request.responseType).toBe('blob');
    download.flush(new Blob(['x']));
  });
});
