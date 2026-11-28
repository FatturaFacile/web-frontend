import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { BeekeepingApiService } from './beekeeping-api.service';

interface Case {
  name: string;
  call: (service: BeekeepingApiService) => Observable<unknown>;
  method: string;
  url: string;
  params?: Record<string, string>;
  body?: unknown;
  blob?: boolean;
}

const base = `${environment.apiBaseUrl}/beekeeping`;

const CASES: Case[] = [
  { name: 'getLookups', call: (s) => s.getLookups(), method: 'GET', url: `${base}/lookups` },
  { name: 'getDashboard', call: (s) => s.getDashboard(), method: 'GET', url: `${base}/dashboard` },
  { name: 'getMap', call: (s) => s.getMap(), method: 'GET', url: `${base}/map` },
  { name: 'listApiaries', call: (s) => s.listApiaries(), method: 'GET', url: `${base}/apiaries` },
  {
    name: 'createApiary',
    call: (s) => s.createApiary({ code: 'A' } as never),
    method: 'POST',
    url: `${base}/apiaries`,
    body: { code: 'A' },
  },
  {
    name: 'updateApiary',
    call: (s) => s.updateApiary('a-1', { name: 'B' }),
    method: 'PUT',
    url: `${base}/apiaries/a-1`,
    body: { name: 'B' },
  },
  {
    name: 'deleteApiary',
    call: (s) => s.deleteApiary('a-1'),
    method: 'DELETE',
    url: `${base}/apiaries/a-1`,
  },
  {
    name: 'getApiaryLocks',
    call: (s) => s.getApiaryLocks('a-1'),
    method: 'GET',
    url: `${base}/apiaries/a-1/locks`,
  },
  {
    name: 'listHives',
    call: (s) => s.listHives({ apiary_id: 'a-1', status: null }),
    method: 'GET',
    url: `${base}/hives`,
    params: { apiary_id: 'a-1' },
  },
  {
    name: 'createHive',
    call: (s) => s.createHive({ code: 'H' } as never),
    method: 'POST',
    url: `${base}/hives`,
    body: { code: 'H' },
  },
  {
    name: 'updateHive',
    call: (s) => s.updateHive('h-1', { supers_count: 2 }),
    method: 'PUT',
    url: `${base}/hives/h-1`,
    body: { supers_count: 2 },
  },
  {
    name: 'deleteHive',
    call: (s) => s.deleteHive('h-1'),
    method: 'DELETE',
    url: `${base}/hives/h-1`,
  },
  {
    name: 'getHiveByQr',
    call: (s) => s.getHiveByQr('tok'),
    method: 'GET',
    url: `${base}/hives/by-qr/tok`,
  },
  {
    name: 'listInspections',
    call: (s) => s.listInspections('h-1'),
    method: 'GET',
    url: `${base}/hives/h-1/inspections`,
  },
  {
    name: 'createInspection',
    call: (s) => s.createInspection('h-1', { queen_seen: true } as never),
    method: 'POST',
    url: `${base}/hives/h-1/inspections`,
    body: { queen_seen: true },
  },
  {
    name: 'createBatchInspection',
    call: (s) => s.createBatchInspection({ apiary_id: 'a-1', hive_ids: ['h-1'] } as never),
    method: 'POST',
    url: `${base}/inspections/batch`,
    body: { apiary_id: 'a-1', hive_ids: ['h-1'] },
  },
  {
    name: 'listTreatments',
    call: (s) => s.listTreatments({ apiary_id: 'a-1', year: 2026 }),
    method: 'GET',
    url: `${base}/varroa/treatments`,
    params: { apiary_id: 'a-1', year: '2026' },
  },
  {
    name: 'createTreatment',
    call: (s) => s.createTreatment({ product: 'amitraz' } as never),
    method: 'POST',
    url: `${base}/varroa/treatments`,
    body: { product: 'amitraz' },
  },
  {
    name: 'listVarroaCounts',
    call: (s) => s.listVarroaCounts('h-1'),
    method: 'GET',
    url: `${base}/varroa/counts`,
    params: { hive_id: 'h-1' },
  },
  {
    name: 'createVarroaCount',
    call: (s) => s.createVarroaCount({ mites_per_day: 3 } as never),
    method: 'POST',
    url: `${base}/varroa/counts`,
    body: { mites_per_day: 3 },
  },
  {
    name: 'listMovements',
    call: (s) => s.listMovements(),
    method: 'GET',
    url: `${base}/movements`,
  },
  {
    name: 'createMovement',
    call: (s) => s.createMovement({ kind: 'sale' } as never),
    method: 'POST',
    url: `${base}/movements`,
    body: { kind: 'sale' },
  },
  {
    name: 'changeMovementStatus',
    call: (s) => s.changeMovementStatus('m-1', 'completed', '2026-06-15'),
    method: 'POST',
    url: `${base}/movements/m-1/status`,
    body: { status: 'completed', arrival_date: '2026-06-15' },
  },
  { name: 'listCensus', call: (s) => s.listCensus(), method: 'GET', url: `${base}/census` },
  {
    name: 'generateCensus',
    call: (s) => s.generateCensus(2026, 'IT'),
    method: 'POST',
    url: `${base}/census/generate`,
    body: { census_year: 2026, country: 'IT' },
  },
  {
    name: 'submitCensus',
    call: (s) => s.submitCensus('c-1', 'REF'),
    method: 'POST',
    url: `${base}/census/c-1/submit`,
    body: { submission_reference: 'REF' },
  },
  {
    name: 'exportCensus csv',
    call: (s) => s.exportCensus('c-1', 'csv'),
    method: 'GET',
    url: `${base}/census/c-1/export/csv`,
    blob: true,
  },
  {
    name: 'exportCensus xml',
    call: (s) => s.exportCensus('c-1', 'xml'),
    method: 'GET',
    url: `${base}/census/c-1/export/xml`,
    blob: true,
  },
  {
    name: 'listIntakes pending',
    call: (s) => s.listIntakes(true),
    method: 'GET',
    url: `${base}/intakes`,
    params: { pending: '1' },
  },
  {
    name: 'createIntake',
    call: (s) => s.createIntake({ apiary_id: 'a-1' } as never),
    method: 'POST',
    url: `${base}/intakes`,
    body: { apiary_id: 'a-1' },
  },
  { name: 'listBatches', call: (s) => s.listBatches(), method: 'GET', url: `${base}/batches` },
  {
    name: 'createBatch',
    call: (s) => s.createBatch({ intake_ids: ['i-1'] } as never),
    method: 'POST',
    url: `${base}/batches`,
    body: { intake_ids: ['i-1'] },
  },
  { name: 'getBatch', call: (s) => s.getBatch('b-1'), method: 'GET', url: `${base}/batches/b-1` },
  {
    name: 'saveAnalysis',
    call: (s) => s.saveAnalysis('b-1', { moisture_pct: 17 } as never),
    method: 'PUT',
    url: `${base}/batches/b-1/analysis`,
    body: { moisture_pct: 17 },
  },
  {
    name: 'createJarringRun',
    call: (s) => s.createJarringRun('b-1', { jars_count: 4 } as never),
    method: 'POST',
    url: `${base}/batches/b-1/jarring`,
    body: { jars_count: 4 },
  },
  {
    name: 'traceBackward',
    call: (s) => s.traceBackward('HNY 1/2'),
    method: 'GET',
    url: `${base}/traceability/backward/HNY%201%2F2`,
  },
  {
    name: 'traceForward',
    call: (s) => s.traceForward('batch', 'b-1'),
    method: 'GET',
    url: `${base}/traceability/forward`,
    params: { type: 'batch', id: 'b-1' },
  },
  {
    name: 'getTaxProfile',
    call: (s) => s.getTaxProfile('CH'),
    method: 'GET',
    url: `${base}/tax/profile`,
    params: { country: 'CH' },
  },
  {
    name: 'saveTaxProfile',
    call: (s) => s.saveTaxProfile({ country: 'IT', regime: 'ordinary' } as never),
    method: 'PUT',
    url: `${base}/tax/profile`,
    body: { country: 'IT', regime: 'ordinary' },
  },
  {
    name: 'quoteTax',
    call: (s) => s.quoteTax({ country: 'IT', net_amount: 100 } as never),
    method: 'POST',
    url: `${base}/tax/quote`,
    body: { country: 'IT', net_amount: 100 },
  },
  {
    name: 'downloadDocument',
    call: (s) =>
      s.downloadDocument('varroa-register', { year: 2026, apiary_id: null, locale: 'it' }),
    method: 'GET',
    url: `${base}/documents/varroa-register`,
    params: { year: '2026', locale: 'it' },
    blob: true,
  },
];

describe('BeekeepingApiService', () => {
  let service: BeekeepingApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [BeekeepingApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BeekeepingApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it.each(CASES)('$name calls $method $url', (testCase) => {
    testCase.call(service).subscribe();
    const request = httpTesting.expectOne((req) => req.url === testCase.url);

    expect(request.request.method).toBe(testCase.method);
    for (const [key, value] of Object.entries(testCase.params ?? {})) {
      expect(request.request.params.get(key), key).toBe(value);
    }
    if (testCase.body !== undefined) {
      expect(request.request.body).toEqual(testCase.body);
    }
    expect(request.request.responseType).toBe(testCase.blob ? 'blob' : 'json');
    request.flush(testCase.blob ? new Blob(['x']) : { data: {} });
  });

  it('drops the empty filters of a list', () => {
    service.listHives({ apiary_id: null, status: '' }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/hives`);

    expect(request.request.params.keys()).toEqual([]);
    request.flush({ data: [] });
  });
});
