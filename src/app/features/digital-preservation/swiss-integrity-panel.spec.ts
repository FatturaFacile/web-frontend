import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18nService } from '@core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { SwissIntegrityApiService } from './swiss-integrity-api.service';
import { SwissIntegrityPanelComponent } from './swiss-integrity-panel.component';
import {
  SwissIntegrityReport,
  SwissPeriodicCheck,
  SwissProcedureDossier,
} from './swiss-integrity.models';

const base = `${environment.apiBaseUrl}/preservation`;
const BATCH = '11111111-1111-4111-8111-111111111111';

const report = (over: Partial<SwissIntegrityReport> = {}): SwissIntegrityReport => ({
  batch_number: 'PB-2026-0001',
  status: 'sealed',
  jurisdiction: 'CH',
  generated_at: '2026-03-31T10:00:00Z',
  item_count: 12,
  merkle_root_sha256: 'deadbeef',
  merkle_valid: true,
  chain_valid: true,
  timestamped: true,
  checks_total: 3,
  checks_passed: 3,
  checks_failed: 0,
  last_check_at: '2026-03-01T10:00:00Z',
  last_check_passed: true,
  accesses: 4,
  ...over,
});

const check = (id: string): SwissPeriodicCheck => ({
  id,
  batch_id: BATCH,
  check_type: 'integrity',
  passed: true,
  files_checked: 12,
  files_failed: 0,
  details: {},
  performed_at: '2026-03-01T10:00:00Z',
  performed_by: null,
});

const dossier = (id: string, status: SwissProcedureDossier['status']): SwissProcedureDossier => ({
  id,
  version: 1,
  title: 'Procedure',
  organisation_description: 'o',
  responsibilities: 'r',
  process_description: 'p',
  technical_description: 't',
  security_measures: 's',
  periodic_check_policy: 'c',
  valid_from: '2026-01-01',
  status,
  content_sha256: null,
  approved_by: null,
  approved_at: null,
});

const batch = (over: Record<string, unknown>) => ({ id: BATCH, batch_number: 'PB-2026-0001', jurisdiction: 'CH', status: 'sealed', ...over });

describe('SwissIntegrityApiService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { translate: (k: string) => k, instant: (k: string) => k, currentLanguage: signal('en') } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('calls the GeBüV endpoints of the preservation module', () => {
    const api = TestBed.inject(SwissIntegrityApiService);
    api.integrityReport(BATCH).subscribe();
    api.periodicChecks(BATCH).subscribe();
    api.runPeriodicChecks(BATCH).subscribe();
    api.dossiers().subscribe();
    api.approveDossier('d1').subscribe();

    expect(http.expectOne(`${base}/batches/${BATCH}/integrity-audit-report`).request.method).toBe('GET');
    expect(http.expectOne((r) => r.url === `${base}/batches/${BATCH}/periodic-checks` && r.method === 'GET').request.method).toBe('GET');
    expect(http.expectOne((r) => r.url === `${base}/batches/${BATCH}/periodic-checks` && r.method === 'POST').request.method).toBe('POST');
    expect(http.expectOne(`${base}/gebuev/dossiers`).request.method).toBe('GET');
    expect(http.expectOne(`${base}/gebuev/dossiers/d1/approve`).request.method).toBe('POST');
  });
});

describe('SwissIntegrityPanelComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: I18nService, useValue: { translate: (k: string) => k, instant: (k: string) => k, currentLanguage: signal('en') } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const envelope = (data: unknown) => ({ success: true, message: '', data });

  const open = async () => {
    const fixture = TestBed.createComponent(SwissIntegrityPanelComponent);
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === `${base}/batches`)
      .flush({
        ...envelope([batch({}), batch({ id: 'it', jurisdiction: 'IT' }), batch({ id: 'dr', status: 'draft' })]),
        meta: { current_page: 1, last_page: 1, per_page: 100, total: 3 },
      });
    http.expectOne(`${base}/gebuev/dossiers`).flush(envelope([dossier('d1', 'draft')]));
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  };

  const select = async (fixture: Awaited<ReturnType<typeof open>>, rep: SwissIntegrityReport) => {
    const pending = fixture.componentInstance.selectBatch(BATCH);
    http.expectOne(`${base}/batches/${BATCH}/periodic-checks`).flush(envelope([check('c1')]));
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(`${base}/batches/${BATCH}/integrity-audit-report`).flush(envelope(rep));
    await pending;
    fixture.detectChanges();
  };

  it('offers only the sealed Swiss batches and lists the dossier versions', async () => {
    const fixture = await open();

    expect(fixture.componentInstance.batches().map((b) => b.id)).toEqual([BATCH]);
    expect(fixture.componentInstance.dossiers().length).toBe(1);
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="swiss-approve-dossier"]')).not.toBeNull();
  });

  it('shows the verdict, the Merkle root and the periodic checks of the chosen batch', async () => {
    const fixture = await open();
    await select(fixture, report());
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelector('[data-testid="swiss-verdict"]')?.textContent).toContain('PRESERVATION.SWISS.INTEGRITY_OK');
    expect(host.textContent).toContain('deadbeef');
    expect(host.querySelectorAll('[data-testid="swiss-checks"] tbody tr').length).toBe(1);
  });

  it.each([{ merkle_valid: false }, { chain_valid: false }, { last_check_passed: false }])(
    'does not confirm the integrity with %o',
    async (over) => {
      const fixture = await open();
      await select(fixture, report(over));
      const verdict = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="swiss-verdict"]');

      expect(verdict?.textContent).toContain('PRESERVATION.SWISS.INTEGRITY_FAILED');
    },
  );

  it('judges only what the report says and the dossier in force', async () => {
    const { componentInstance: panel } = await open();
    const bare = report({ timestamped: false, checks_total: 0, checks_passed: 0, last_check_at: null, last_check_passed: null });

    expect(panel.intact(bare)).toBe(true);
    expect(panel.reportRows(bare).map((row) => row.ok)).toEqual([true, true, null, null, false]);

    panel.dossiers.set([dossier('d1', 'approved')]);
    expect(panel.reportRows(report()).map((row) => [row.ok, row.detail])).toEqual([
      [true, '12'],
      [true, ''],
      [true, ''],
      [true, '3 / 3'],
      [true, 'v1'],
    ]);
  });

  it('runs the periodic checks and reloads the batch', async () => {
    const fixture = await open();
    await select(fixture, report());

    const pending = fixture.componentInstance.runChecks();
    http.expectOne((r) => r.url === `${base}/batches/${BATCH}/periodic-checks` && r.method === 'POST').flush(envelope([check('c2')]));
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne((r) => r.url === `${base}/batches/${BATCH}/periodic-checks` && r.method === 'GET').flush(envelope([check('c2'), check('c1')]));
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(`${base}/batches/${BATCH}/integrity-audit-report`).flush(envelope(report()));
    await pending;

    expect(fixture.componentInstance.checks().length).toBe(2);
    expect(fixture.componentInstance.running()).toBe(false);
  });

  it('approves a draft dossier and reloads the list', async () => {
    const fixture = await open();

    const pending = fixture.componentInstance.approve('d1');
    http.expectOne(`${base}/gebuev/dossiers/d1/approve`).flush(envelope(dossier('d1', 'approved')));
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne(`${base}/gebuev/dossiers`).flush(envelope([dossier('d1', 'approved')]));
    await pending;

    expect(fixture.componentInstance.dossiers()[0].status).toBe('approved');
  });

  it('shows an error when the report cannot be loaded', async () => {
    const fixture = await open();
    const pending = fixture.componentInstance.selectBatch(BATCH);
    http.expectOne(`${base}/batches/${BATCH}/periodic-checks`).flush({}, { status: 500, statusText: 'Server Error' });
    await pending;

    expect(fixture.componentInstance.error()).toBe('PRESERVATION.SWISS.LOAD_FAILED');
    expect(fixture.componentInstance.report()).toBeNull();
  });
});
