import { TestBed } from '@angular/core/testing';
import { GrIrClosingApiService } from '@data-access/procurement/grir-closing-api.service';
import {
  GrIrClosingPreview,
  GrIrClosingRun,
  isReversalPending,
  toPeriodKey,
} from '@domain/procurement/grir-closing.models';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GrIrClosingStore, upsertRun } from './grir-closing.store';

const run = (id: string, overrides: Partial<GrIrClosingRun> = {}): GrIrClosingRun => ({
  id,
  period_key: '2028-11',
  period_end: '2028-11-30',
  status: 'posted',
  reversal_status: 'pending',
  reversal_date: '2028-12-01',
  accounting_standard: 'swiss_or',
  clearing_account_code: '2010',
  accrued_account_code: '2300',
  currency: 'CHF',
  total_amount: '1250.00',
  line_count: 2,
  journal_entry_id: 'je-1',
  reversal_journal_entry_id: null,
  posted_at: null,
  reversed_at: null,
  reversal_reason: null,
  ...overrides,
});

const preview = (overrides: Partial<GrIrClosingPreview> = {}): GrIrClosingPreview => ({
  period_key: '2028-11',
  period_end: '2028-11-30',
  reversal_date: '2028-12-01',
  accounts: {
    accounting_standard: 'swiss_or',
    clearing_account_code: '2010',
    clearing_account_name: 'GR/IR Clearing Account',
    accrued_account_code: '2300',
    accrued_account_name: 'Accrued liabilities',
    source: 'config',
  },
  currency: 'CHF',
  total_amount: '1250.00',
  line_count: 2,
  lines: [],
  existing_run: null,
  ...overrides,
});

describe('GR/IR closing helpers', () => {
  it('builds the YYYY-MM period key with a padded month', () => {
    expect(toPeriodKey(new Date(2028, 0, 15))).toBe('2028-01');
    expect(toPeriodKey(new Date(2028, 10, 30))).toBe('2028-11');
  });

  it('flags only the closings whose reversal is pending', () => {
    expect(isReversalPending({ reversal_status: 'pending' })).toBe(true);
    expect(isReversalPending({ reversal_status: 'posted' })).toBe(false);
    expect(isReversalPending({ reversal_status: 'not_required' })).toBe(false);
  });

  it('upserts a run by id, new periods first', () => {
    const rows = [run('a'), run('b')];
    expect(upsertRun(rows, run('b', { status: 'reversed' })).map((r) => r.status)).toEqual(['posted', 'reversed']);
    expect(upsertRun(rows, run('c')).map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('GrIrClosingStore', () => {
  const api = { list: vi.fn(), preview: vi.fn(), run: vi.fn(), reverse: vi.fn(), get: vi.fn() };
  let store: InstanceType<typeof GrIrClosingStore>;

  beforeEach(() => {
    vi.resetAllMocks();
    TestBed.configureTestingModule({
      providers: [GrIrClosingStore, { provide: GrIrClosingApiService, useValue: api }],
    });
    store = TestBed.inject(GrIrClosingStore);
  });

  it('loads the closings', async () => {
    api.list.mockReturnValue(of([run('a')]));
    await store.load();
    expect(store.runs()).toHaveLength(1);
    expect(store.failed()).toBe(false);
  });

  it('keeps the error of a failed load', async () => {
    api.list.mockReturnValue(throwError(() => ({ error: { message: 'forbidden' } })));
    await store.load();
    expect(store.failed()).toBe(true);
    expect(store.error()).toBe('forbidden');
  });

  it('previews a month and allows closing it when it was not closed yet', async () => {
    api.preview.mockReturnValue(of(preview()));
    const outcome = await store.loadPreview('2028-11');
    expect(outcome.ok).toBe(true);
    expect(api.preview).toHaveBeenCalledWith('2028-11');
    expect(store.canClose()).toBe(true);
    expect(store.hasAccrual()).toBe(true);
  });

  it('does not allow closing a month that already has a closing', async () => {
    api.preview.mockReturnValue(of(preview({ existing_run: run('a') })));
    await store.loadPreview('2028-11');
    expect(store.canClose()).toBe(false);
  });

  it('reports a month without goods received not invoiced as having no accrual', async () => {
    api.preview.mockReturnValue(of(preview({ total_amount: '0.00', line_count: 0 })));
    await store.loadPreview('2028-11');
    expect(store.hasAccrual()).toBe(false);
    expect(store.canClose()).toBe(true);
  });

  it('closes the month: the run joins the list and blocks a second closing', async () => {
    api.preview.mockReturnValue(of(preview()));
    api.run.mockReturnValue(of(run('new')));
    await store.loadPreview('2028-11');
    const outcome = await store.close('2028-11');

    expect(outcome.ok).toBe(true);
    expect(store.runs().map((r) => r.id)).toEqual(['new']);
    expect(store.preview()?.existing_run?.id).toBe('new');
    expect(store.canClose()).toBe(false);
    expect(store.busy()).toBe(false);
  });

  it('returns the API message when the closing fails', async () => {
    api.run.mockReturnValue(throwError(() => ({ error: { message: 'period locked' } })));
    const outcome = await store.close('2028-11');
    expect(outcome.ok).toBe(false);
    expect(outcome.message).toBe('period locked');
    expect(store.busy()).toBe(false);
  });

  it('replaces the run with its reversed version', async () => {
    api.list.mockReturnValue(of([run('a')]));
    api.reverse.mockReturnValue(of(run('a', { status: 'reversed', reversal_status: 'posted' })));
    await store.load();
    const outcome = await store.reverse('a', { reason: 'adjust' });

    expect(outcome.ok).toBe(true);
    expect(api.reverse).toHaveBeenCalledWith('a', { reason: 'adjust' });
    expect(store.runs()[0].reversal_status).toBe('posted');
  });
});
