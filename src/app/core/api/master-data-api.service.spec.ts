import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MasterDataApiService } from './master-data-api.service';

describe('MasterDataApiService', () => {
  let service: MasterDataApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/mdm`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [MasterDataApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MasterDataApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it('looks the registries up and keeps the warnings of the answer', async () => {
    const result = firstValueFrom(service.lookupRegistry({ q: 'CHE-116.281.710', scope: 'ch', limit: 5 }));

    const req = httpTesting.expectOne((r) => r.url === `${base}/registry-lookup`);
    expect(req.request.params.get('q')).toBe('CHE-116.281.710');
    expect(req.request.params.get('scope')).toBe('ch');
    expect(req.request.params.get('limit')).toBe('5');
    req.flush({
      success: true,
      message: 'ok',
      data: [{ legal_name: 'Alpina' }],
      meta: { query_type: 'swiss_uid', normalized_term: 'CHE-116.281.710', from_cache: true, warnings: [{ registry: 'it', reason: 'unavailable' }] },
    });

    const lookup = await result;
    expect(lookup.results).toHaveLength(1);
    expect(lookup.meta.from_cache).toBe(true);
    expect(lookup.meta.warnings[0].reason).toBe('unavailable');
  });

  it('detects duplicates with a POST of the key fields', async () => {
    const result = firstValueFrom(service.detectDuplicates({ company_name: 'Rossi', persist: true }));

    const req = httpTesting.expectOne(`${base}/detect-duplicates`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ company_name: 'Rossi', persist: true });
    req.flush({ success: true, message: 'ok', data: [{ similarity_score_percentage: 100 }] });

    expect(await result).toHaveLength(1);
  });

  it('previews and runs a merge', async () => {
    const preview = firstValueFrom(service.mergePreview(['a', 'b']));
    const previewReq = httpTesting.expectOne((r) => r.url === `${base}/merge-preview`);
    expect(previewReq.request.params.getAll('partner_ids[]') ?? previewReq.request.params.getAll('partner_ids')).toBeTruthy();
    previewReq.flush({ success: true, message: 'ok', data: [] });
    expect(await preview).toEqual([]);

    const merged = firstValueFrom(service.merge({ survivor_partner_id: 'a', absorbed_partner_ids: ['b'], field_resolutions: { email: 'b' } }));
    const mergeReq = httpTesting.expectOne(`${base}/merge`);
    expect(mergeReq.request.body).toEqual({ survivor_partner_id: 'a', absorbed_partner_ids: ['b'], field_resolutions: { email: 'b' } });
    mergeReq.flush({ success: true, message: 'ok', data: [{ id: 'audit-1' }] });
    expect((await merged)[0].id).toBe('audit-1');
  });

  it('lists the queue with filters and resolves a candidate', async () => {
    const page = firstValueFrom(service.listCandidates({ resolution_action: 'Pending', min_score: 90, page: 2 }));
    const listReq = httpTesting.expectOne((r) => r.url === `${base}/duplicates`);
    expect(listReq.request.params.get('resolution_action')).toBe('Pending');
    expect(listReq.request.params.get('min_score')).toBe('90');
    listReq.flush({ success: true, message: 'ok', data: [{ id: 'c-1' }], meta: { current_page: 2, per_page: 25, total: 30, last_page: 2 } });
    const result = await page;
    expect(result.items).toHaveLength(1);
    expect(result.meta?.total).toBe(30);

    const resolved = firstValueFrom(service.resolveCandidate('c-1', { action: 'KeepBoth' }));
    const resolveReq = httpTesting.expectOne(`${base}/duplicates/c-1/resolve`);
    expect(resolveReq.request.body).toEqual({ action: 'KeepBoth' });
    resolveReq.flush({ success: true, message: 'ok', data: { id: 'c-1', resolution_action: 'KeepBoth' } });
    expect((await resolved).resolution_action).toBe('KeepBoth');
  });

  it('starts the batch and reads the merge audits', async () => {
    const batch = firstValueFrom(service.startBatch({ enrich: true, scan_duplicates: false }));
    const batchReq = httpTesting.expectOne(`${base}/batch-enrich`);
    expect(batchReq.request.body).toEqual({ enrich: true, scan_duplicates: false });
    batchReq.flush({ success: true, message: 'ok', data: { enrich: true, scan_duplicates: false } });
    expect((await batch).scan_duplicates).toBe(false);

    const audits = firstValueFrom(service.listMergeAudits({ page: 1 }));
    httpTesting.expectOne((r) => r.url === `${base}/merge-audits`).flush({ success: true, message: 'ok', data: [], meta: { current_page: 1, per_page: 25, total: 0, last_page: 1 } });
    expect((await audits).items).toEqual([]);
  });
});
