import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TpAgreement, TpRunDetail, TpRunPreview, TransferPricingApiService } from '@core';
import { RunWizardStore } from './run-wizard.store';

const wrap = <T>(data: T) => ({ success: true, message: '', data });

function agreement(id: string, currency = 'CHF'): TpAgreement {
  return { id, contract_code: id.toUpperCase(), currency, status: 'ACTIVE' } as TpAgreement;
}

const preview = {
  header: {},
  waterfall: [],
  by_agreement: [],
  invoices_preview: [],
  cost_sources: [],
} as unknown as TpRunPreview;

describe('RunWizardStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof RunWizardStore>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap({ period_kinds: ['MONTHLY'] }))),
      listAgreements: vi.fn(() =>
        of({ ...wrap([agreement('a1'), agreement('a2', 'EUR')]), meta: {} }),
      ),
      previewRun: vi.fn(() => of(wrap(preview))),
      createRun: vi.fn(() => of(wrap({ id: 'r1', status: 'SIMULATED' } as TpRunDetail))),
      approveRun: vi.fn(() => of(wrap({ id: 'r1', status: 'INVOICED' } as TpRunDetail))),
    };
    TestBed.configureTestingModule({
      providers: [RunWizardStore, { provide: TransferPricingApiService, useValue: api }],
    });
    store = TestBed.inject(RunWizardStore);
  });

  it('loads the dictionary and the active agreements', async () => {
    await store.init();

    expect(api['listAgreements']).toHaveBeenCalledWith({ status: 'ACTIVE', per_page: 100 });
    expect(store.agreements()).toHaveLength(2);
  });

  it('selects agreements, follows their currency and forgets a stale preview', async () => {
    await store.init();
    await store.runPreview();
    store.toggleAgreement('a2', true);

    expect(store.form().agreement_ids).toEqual(['a2']);
    expect(store.form().currency).toBe('EUR');
    expect(store.preview()).toBeNull();
    expect(store.selectedAgreements().map((entry) => entry.id)).toEqual(['a2']);

    store.toggleAgreement('a2', false);
    expect(store.form().agreement_ids).toEqual([]);
  });

  it('moves the period when the kind changes', () => {
    store.patchForm({ period_start: '2028-05-10' });
    store.setPeriodKind('QUARTERLY');

    expect(store.form().period_start).toBe('2028-04-01');
    expect(store.form().period_end).toBe('2028-06-30');
  });

  it('sends the overrides with the preview and drops one when it is removed', async () => {
    store.toggleAgreement('a1', true);
    store.setOverride('s1', 'SHAREHOLDER_COST_EXCLUDED', '  Board meeting  ');
    store.setOverride('s1', 'PASS_THROUGH_NO_MARKUP', 'Third party licence');
    store.setOverride('s2', 'ELIGIBLE_DIRECT', 'Direct labour');

    expect(store.overrides()).toHaveLength(2);
    await store.runPreview();

    const payload = api['previewRun'].mock.calls[0][0];
    expect(payload.agreement_ids).toEqual(['a1']);
    expect(payload.overrides).toContainEqual({
      source_reference_id: 's1',
      classification: 'PASS_THROUGH_NO_MARKUP',
      note: 'Third party licence',
    });

    store.removeOverride('s1');
    expect(store.overrides().map((override) => override.source_reference_id)).toEqual(['s2']);
  });

  it('keeps the key of the problem when the preview fails', async () => {
    api['previewRun'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { code: 'custom_key_not_100' } }),
      ),
    );

    const outcome = await store.runPreview();

    expect(outcome.ok).toBe(false);
    expect(store.error()).toBe('tp.error.custom_key_not_100');
    expect(store.loading()).toBe(false);
  });

  it('saves the simulation and approves it', async () => {
    store.toggleAgreement('a1', true);

    expect((await store.saveSimulation()).ok).toBe(true);
    expect(store.run()?.status).toBe('SIMULATED');

    expect((await store.approve()).ok).toBe(true);
    expect(api['approveRun']).toHaveBeenCalledWith('r1');
    expect(store.run()?.status).toBe('INVOICED');
  });

  it('refuses to approve before the simulation is saved', async () => {
    const outcome = await store.approve();

    expect(outcome.ok).toBe(false);
    expect(api['approveRun']).not.toHaveBeenCalled();
  });
});
