import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService } from '@core';
import { IpFeedbackService } from './ip-feedback.service';
import { quarterOption } from './intellectual-property.util';
import {
  agreement,
  pageMeta,
  statement,
  statementPreview,
  wrap,
} from './intellectual-property.testing';
import {
  ROYALTY_PREVIEW_DEBOUNCE_MS,
  RoyaltySimulatorStore,
  emptyOverrides,
  statementPayloadOf,
} from './royalty-simulator.store';

describe('statementPayloadOf', () => {
  it('sends the agreement, the quarter and the figures typed by hand', () => {
    const payload = statementPayloadOf('ag-1', quarterOption(2026, 4), {
      ...emptyOverrides(),
      returns: 250,
    });

    expect(payload).toMatchObject({
      agreement_id: 'ag-1',
      period_start: '2026-10-01',
      period_end: '2026-12-31',
      returns: 250,
      gross_sales_amount: null,
    });
  });
});

describe('RoyaltySimulatorStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let feedback: { attempt: ReturnType<typeof vi.fn> };
  let store: InstanceType<typeof RoyaltySimulatorStore>;

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      listAgreements: vi.fn(() => of(wrap([agreement()], pageMeta))),
      listStatements: vi.fn(() => of(wrap([statement()], pageMeta))),
      previewStatement: vi.fn(() => of(wrap(statementPreview))),
      saveStatement: vi.fn(() => of(wrap(statement()))),
      confirmStatement: vi.fn(() => of(wrap(statement({ status: 'INVOICED' })))),
    };
    feedback = {
      attempt: vi.fn(async (source) => {
        const response = await new Promise<{ data: unknown }>((resolve) =>
          source.subscribe(resolve),
        );
        return {
          data: response.data,
          outcome: { ok: true, errorKey: null, detail: null, errors: {} },
        };
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        RoyaltySimulatorStore,
        { provide: IntellectualPropertyApiService, useValue: api },
        { provide: IpFeedbackService, useValue: feedback },
      ],
    });
    store = TestBed.inject(RoyaltySimulatorStore);
  });

  afterEach(() => {
    store.dispose();
    vi.useRealTimers();
  });

  it('loads the agreements and the statements', async () => {
    await store.init();

    expect(store.agreements()).toHaveLength(1);
    expect(store.statements()).toHaveLength(1);
  });

  it('does not simulate before an agreement is picked', async () => {
    store.pickQuarter(quarterOption(2026, 3));
    await vi.advanceTimersByTimeAsync(ROYALTY_PREVIEW_DEBOUNCE_MS);

    expect(store.ready()).toBe(false);
    expect(api['previewStatement']).not.toHaveBeenCalled();
  });

  it('simulates once after the last change and exposes the settlement', async () => {
    await store.init();
    store.pickAgreement('ag-1');
    store.setOverride({ returns: 100 });
    store.setOverride({ returns: 200 });
    await vi.advanceTimersByTimeAsync(ROYALTY_PREVIEW_DEBOUNCE_MS);

    expect(api['previewStatement']).toHaveBeenCalledTimes(1);
    expect(api['previewStatement'].mock.calls[0][0]).toMatchObject({
      agreement_id: 'ag-1',
      returns: 200,
    });
    expect(store.preview()?.statement?.net_settlement_amount).toBe(1900);
    expect(store.hasShortfall()).toBe(true);
    expect(store.agreement()?.contract_code).toBe('LIC-1');
  });

  it('reports the translated error when the simulation is refused', async () => {
    api['previewStatement'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'period_outside_agreement' } }),
      ),
    );
    store.pickAgreement('ag-1');
    await vi.advanceTimersByTimeAsync(ROYALTY_PREVIEW_DEBOUNCE_MS);

    expect(store.error()).toBe('intellectualProperty.error.period_outside_agreement');
    expect(store.preview()).toBeNull();
  });

  it('saves a draft with the same payload and refreshes the statements', async () => {
    store.pickAgreement('ag-1');
    await store.saveDraft();

    expect(api['saveStatement']).toHaveBeenCalledWith(
      expect.objectContaining({ agreement_id: 'ag-1' }),
    );
    expect(api['listStatements']).toHaveBeenCalled();
  });

  it('confirms a statement and refreshes the list', async () => {
    const ok = await store.confirm('st-1');

    expect(ok).toBe(true);
    expect(api['confirmStatement']).toHaveBeenCalledWith('st-1');
    expect(api['listStatements']).toHaveBeenCalledTimes(1);
  });

  it('filters the statements by status', async () => {
    await store.setStatementFilters({ statusFilter: 'DISPUTED' });

    expect(api['listStatements'].mock.calls.at(-1)?.[0]).toMatchObject({ status: 'DISPUTED' });
  });
});
