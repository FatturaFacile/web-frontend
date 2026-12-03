import { TestBed } from '@angular/core/testing';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyRows, messageSpy, pageOf, screenProviders, settle } from '../../../../testing/supplier-portal';
import { RunsPageComponent } from './runs.page';

const run = (patch: Record<string, unknown> = {}) => ({
  id: 'run-1',
  documentNumber: 'SB-0001',
  supplierName: 'Alfa Srl',
  agreementNumber: 'AG-1',
  periodFrom: '2028-03-01',
  periodTo: '2028-03-31',
  totalGross: '122.00',
  currency: 'EUR',
  status: 'ISSUED',
  sdi: { status: 'ACCEPTED' },
  ...patch,
});

describe('RunsPageComponent', () => {
  const api = { runs: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.runs.mockReturnValue(of(pageOf([run(), run({ id: 'run-2', documentNumber: null, status: 'DRAFT', sdi: null })])));
    TestBed.configureTestingModule({ providers: [...screenProviders(messageSpy()), { provide: SelfBillingApiService, useValue: api }] });
  });

  it('lists the runs with the status and the SDI outcome when there is one', async () => {
    const fixture = TestBed.createComponent(RunsPageComponent);
    await settle(fixture);

    expect(api.runs).toHaveBeenCalledWith({ status: null, page: 1, perPage: 25 });
    const [issued, draft] = bodyRows(fixture.nativeElement);
    expect(issued.textContent).toContain('SB-0001');
    expect(issued.textContent).toContain('SELF_BILLING.SDI_STATUS.ACCEPTED');
    expect(issued.querySelector('a')?.getAttribute('href')).toBe('/supplier-portal/self-billing/runs/run-1');
    expect(draft.querySelector('[data-testid="status-tag"]')?.textContent).toContain('SELF_BILLING.RUN_STATUS.DRAFT');
    expect(draft.textContent).not.toContain('SELF_BILLING.SDI_STATUS');
  });

  it('filters by status', async () => {
    const fixture = TestBed.createComponent(RunsPageComponent);
    await settle(fixture);

    fixture.componentInstance.setStatus('GENERATED');

    expect(api.runs).toHaveBeenLastCalledWith({ status: 'GENERATED', page: 1, perPage: 25 });
  });

  it('shows the empty state without runs', async () => {
    api.runs.mockReturnValue(of(pageOf([])));
    const fixture = TestBed.createComponent(RunsPageComponent);
    await settle(fixture);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SELF_BILLING.MESSAGE.EMPTY_RUNS');
  });
});
