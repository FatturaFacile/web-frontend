import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntellectualPropertyApiService } from '@core';
import { IpFeedbackService } from './ip-feedback.service';
import {
  italianCompute,
  ledger,
  pageMeta,
  swissCompute,
  wrap,
} from './intellectual-property.testing';
import {
  PATENT_BOX_DEBOUNCE_MS,
  PatentBoxStore,
  patentBoxPayloadOf,
  emptyOverrides,
} from './patent-box.store';

describe('PatentBoxStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof PatentBoxStore>;

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      listFamilies: vi.fn(() =>
        of(wrap([{ id: 'fam-1', code: 'FAM-1', title: 'Widget' }], pageMeta)),
      ),
      getDictionary: vi.fn(() =>
        of(wrap({ lists: {}, nice_classes: [], parameters: { ch_max_relief_pct: 90 } })),
      ),
      listLedgers: vi.fn(() => of(wrap([ledger()]))),
      computePatentBox: vi.fn(() => of(wrap(italianCompute))),
      saveLedger: vi.fn(() => of(wrap(ledger()))),
      getLedger: vi.fn(() => of(wrap(ledger()))),
      generateDossier: vi.fn(() =>
        of(wrap(ledger({ penalty_protection_dossier_status: 'READY_FOR_TIMESTAMP' }))),
      ),
      sealDossier: vi.fn(() =>
        of(
          wrap(
            ledger({
              penalty_protection_dossier_status: 'TIMESTAMPED_ARCHIVED',
              digital_timestamp_qualified: false,
            }),
          ),
        ),
      ),
      verifyDossier: vi.fn(() =>
        of(
          wrap({
            valid: true,
            expected_hash: 'a',
            actual_hash: 'a',
            status: 'TIMESTAMPED_ARCHIVED',
            timestamp_at: null,
            provider: 'local',
            qualified: false,
          }),
        ),
      ),
    };
    const feedback = {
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
        PatentBoxStore,
        { provide: IntellectualPropertyApiService, useValue: api },
        { provide: IpFeedbackService, useValue: feedback },
      ],
    });
    store = TestBed.inject(PatentBoxStore);
  });

  afterEach(() => {
    store.dispose();
    vi.useRealTimers();
  });

  it('builds the request with the overrides of the buckets', () => {
    expect(
      patentBoxPayloadOf({
        familyId: 'fam-1',
        fiscalYear: 2025,
        regime: 'CH_LAID_ART_24A_CANTONAL',
        overrides: { ...emptyOverrides(), ip_acquisition_costs: 500 },
      }),
    ).toMatchObject({
      ip_family_id: 'fam-1',
      fiscal_year: 2025,
      tax_regime: 'CH_LAID_ART_24A_CANTONAL',
      ip_acquisition_costs: 500,
    });
  });

  it('loads the families, the limits of the dictionary and the ledgers', async () => {
    await store.init();

    expect(store.families()).toHaveLength(1);
    expect(store.parameters()?.ch_max_relief_pct).toBe(90);
    expect(store.ledgers()).toHaveLength(1);
  });

  it('computes after a pause once a family is picked', async () => {
    store.setScope({ familyId: 'fam-1', fiscalYear: 2025 });
    await vi.advanceTimersByTimeAsync(PATENT_BOX_DEBOUNCE_MS);

    expect(api['computePatentBox']).toHaveBeenCalledTimes(1);
    expect(store.result()?.it?.tracking).toHaveLength(3);
    expect(store.isSwiss()).toBe(false);
  });

  it('switches the regime and recomputes with the other regime', async () => {
    api['computePatentBox']
      .mockReturnValueOnce(of(wrap(italianCompute)))
      .mockReturnValueOnce(of(wrap(swissCompute)));
    store.setScope({ familyId: 'fam-1' });
    await vi.advanceTimersByTimeAsync(PATENT_BOX_DEBOUNCE_MS);
    store.setScope({ regime: 'CH_LAID_ART_24A_CANTONAL' });
    await vi.advanceTimersByTimeAsync(PATENT_BOX_DEBOUNCE_MS);

    expect(api['computePatentBox'].mock.calls[1][0].tax_regime).toBe('CH_LAID_ART_24A_CANTONAL');
    expect(store.isSwiss()).toBe(true);
    expect(store.result()?.ch?.relief_pct).toBe(90);
  });

  it('follows the typed buckets with the live nexus ratio before the API answers', async () => {
    store.setScope({ familyId: 'fam-1' });
    await vi.advanceTimersByTimeAsync(PATENT_BOX_DEBOUNCE_MS);
    expect(store.liveNexus()).toBe(1);

    store.setOverride({
      qualifying_rd_internal_costs: 60,
      qualifying_rd_unrelated_outsourced_costs: 0,
      non_qualifying_related_party_rd_costs: 40,
      ip_acquisition_costs: 0,
    });
    expect(store.liveNexus()).toBeCloseTo(0.78, 5);
  });

  it('saves the ledger and opens it', async () => {
    store.setScope({ familyId: 'fam-1' });
    const ok = await store.saveLedger();

    expect(ok).toBe(true);
    expect(store.ledger()?.id).toBe('lg-1');
    expect(api['listLedgers']).toHaveBeenCalled();
  });

  it('generates, seals and verifies the dossier', async () => {
    await store.openLedger('lg-1');
    await store.generateDossier(false);
    expect(api['generateDossier']).toHaveBeenCalledWith('lg-1', false);

    await store.sealDossier();
    expect(store.ledger()?.penalty_protection_dossier_status).toBe('TIMESTAMPED_ARCHIVED');
    expect(store.ledger()?.digital_timestamp_qualified).toBe(false);

    await store.verifyDossier();
    expect(store.verification()?.valid).toBe(true);
  });
});
