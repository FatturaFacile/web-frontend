import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SolarOmApiService } from './solar-om-api.service';

interface Case {
  name: string;
  call: (service: SolarOmApiService) => Observable<unknown>;
  method: string;
  url: string;
  params?: Record<string, string>;
  body?: unknown;
  blob?: boolean;
}

const base = `${environment.apiBaseUrl}/solar-om`;

const CASES: Case[] = [
  { name: 'getLookups', call: (s) => s.getLookups(), method: 'GET', url: `${base}/lookups` },
  {
    name: 'getPortfolio',
    call: (s) => s.getPortfolio({ country: 'IT', soiling_alert: true }, 14),
    method: 'GET',
    url: `${base}/portfolio`,
    params: { country: 'IT', soiling_alert: '1', days: '14' },
  },
  { name: 'listPlants', call: (s) => s.listPlants(), method: 'GET', url: `${base}/plants` },
  { name: 'getTwin', call: (s) => s.getTwin('p-1'), method: 'GET', url: `${base}/plants/p-1/twin` },
  {
    name: 'listModules',
    call: (s) => s.listModules('s-1'),
    method: 'GET',
    url: `${base}/strings/s-1/modules`,
  },
  {
    name: 'getSeries',
    call: (s) => s.getSeries('p-1', '2026-11-01', '2026-11-28'),
    method: 'GET',
    url: `${base}/plants/p-1/series`,
    params: { from: '2026-11-01', to: '2026-11-28' },
  },
  {
    name: 'getLiveLoss',
    call: (s) => s.getLiveLoss('p-1'),
    method: 'GET',
    url: `${base}/plants/p-1/live-loss`,
  },
  {
    name: 'getSla',
    call: (s) => s.getSla('p-1', '2026-11-01', '2026-11-28'),
    method: 'GET',
    url: `${base}/plants/p-1/sla`,
    params: { from: '2026-11-01', to: '2026-11-28' },
  },
  {
    name: 'compute',
    call: (s) => s.compute('p-1', '2026-11-01', '2026-11-28'),
    method: 'POST',
    url: `${base}/plants/p-1/compute`,
    body: { from: '2026-11-01', to: '2026-11-28' },
  },
  {
    name: 'compute without a period',
    call: (s) => s.compute('p-1'),
    method: 'POST',
    url: `${base}/plants/p-1/compute`,
    body: { from: null, to: null },
  },
  {
    name: 'listInspections',
    call: (s) => s.listInspections('p-1'),
    method: 'GET',
    url: `${base}/plants/p-1/inspections`,
  },
  {
    name: 'importInspection',
    call: (s) => s.importInspection('p-1', { inspected_on: '2026-11-16', csv: 'a;b' } as never),
    method: 'POST',
    url: `${base}/plants/p-1/inspections/import`,
    body: { inspected_on: '2026-11-16', csv: 'a;b' },
  },
  {
    name: 'getThermoMap',
    call: (s) => s.getThermoMap('p-1', { inspection_id: 'i-1', inverter_id: null }),
    method: 'GET',
    url: `${base}/plants/p-1/thermography-map`,
    params: { inspection_id: 'i-1' },
  },
  { name: 'getDefect', call: (s) => s.getDefect('d-1'), method: 'GET', url: `${base}/defects/d-1` },
  {
    name: 'createWorkOrder',
    call: (s) => s.createWorkOrder('d-1'),
    method: 'POST',
    url: `${base}/defects/d-1/work-order`,
    body: {},
  },
  {
    name: 'generateRmaDossier',
    call: (s) => s.generateRmaDossier('d-1'),
    method: 'POST',
    url: `${base}/defects/d-1/rma-dossier`,
    body: {},
  },
  {
    name: 'getSoiling',
    call: (s) => s.getSoiling('p-1'),
    method: 'GET',
    url: `${base}/plants/p-1/soiling`,
  },
  {
    name: 'listCampaigns',
    call: (s) => s.listCampaigns({ plant_id: 'p-1', status: 'executed' }),
    method: 'GET',
    url: `${base}/campaigns`,
    params: { plant_id: 'p-1', status: 'executed' },
  },
  {
    name: 'createCampaign',
    call: (s) => s.createCampaign('p-1', { campaign_type: 'panel_washing' } as never),
    method: 'POST',
    url: `${base}/plants/p-1/campaigns`,
    body: { campaign_type: 'panel_washing' },
  },
  {
    name: 'planCampaign',
    call: (s) => s.planCampaign('c-1', '2026-12-02'),
    method: 'POST',
    url: `${base}/campaigns/c-1/plan`,
    body: { scheduled_date: '2026-12-02' },
  },
  {
    name: 'executeCampaign',
    call: (s) => s.executeCampaign('c-1', { executed_on: '2026-12-02' } as never),
    method: 'POST',
    url: `${base}/campaigns/c-1/execute`,
    body: { executed_on: '2026-12-02' },
  },
  {
    name: 'certifyCampaign',
    call: (s) => s.certifyCampaign('c-1'),
    method: 'POST',
    url: `${base}/campaigns/c-1/certify`,
    body: {},
  },
  {
    name: 'listCompliance',
    call: (s) => s.listCompliance({ plant_id: 'p-1', include_completed: true }),
    method: 'GET',
    url: `${base}/compliance`,
    params: { plant_id: 'p-1', include_completed: '1' },
  },
  {
    name: 'generateCompliance',
    call: (s) => s.generateCompliance('p-1'),
    method: 'POST',
    url: `${base}/plants/p-1/compliance/generate`,
    body: {},
  },
  {
    name: 'completeCompliance',
    call: (s) => s.completeCompliance('k-1', { completed_on: '2026-11-10' } as never),
    method: 'POST',
    url: `${base}/compliance/k-1/complete`,
    body: { completed_on: '2026-11-10' },
  },
  {
    name: 'submitCompliance',
    call: (s) => s.submitCompliance('k-1', 'ADM-77'),
    method: 'POST',
    url: `${base}/compliance/k-1/submit`,
    body: { portal_reference: 'ADM-77' },
  },
  {
    name: 'getAdmDeclaration',
    call: (s) => s.getAdmDeclaration('p-1', 2026),
    method: 'GET',
    url: `${base}/plants/p-1/compliance/adm-declaration`,
    params: { year: '2026' },
  },
  {
    name: 'exportAdmDeclaration',
    call: (s) => s.exportAdmDeclaration('p-1', 2026),
    method: 'GET',
    url: `${base}/plants/p-1/compliance/adm-declaration/csv`,
    params: { year: '2026' },
    blob: true,
  },
  {
    name: 'createInvoice',
    call: (s) => s.createInvoice('p-1', { source: 'om_fee' } as never),
    method: 'POST',
    url: `${base}/plants/p-1/invoices`,
    body: { source: 'om_fee' },
  },
];

describe('SolarOmApiService', () => {
  let service: SolarOmApiService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SolarOmApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SolarOmApiService);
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
    service.listCampaigns({ plant_id: null, status: '' }).subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/campaigns`);

    expect(request.request.params.keys()).toEqual([]);
    request.flush({ data: [] });
  });
});
