import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OliveMillApiService } from '@core';
import {
  OliveDashboardStore,
  OliveLookupStore,
  OliveSettlementStore,
  OliveSianStore,
  OliveTankStore,
} from './olive-mill.stores';
import {
  cycle,
  delivery,
  movement,
  pageMeta,
  settlementPreview,
  stats,
  tank,
  wrap,
} from './olive-mill.testing';

const problem = (code: string, context: Record<string, string | number> = {}, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, context } }));

describe('olive mill stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getStats: vi.fn(() => of(wrap(stats()))),
      getReference: vi.fn(() =>
        of(
          wrap({
            constants: {
              density_kg_per_l: 0.916,
              cold_extraction_max_c: 27,
              sian_deadline_days: 6,
              sian_alert_days: 2,
              sms_lead_minutes: 45,
              vegetation_water_max_m3_per_ha: 50,
              default_service_vat_rate: 22,
              default_oil_purchase_vat_rate: 4,
            },
          }),
        ),
      ),
      listTanks: vi.fn(() => of(wrap([tank('1'), tank('2', { category: 'DOP' })]))),
      listCycles: vi.fn(() =>
        of(
          wrap([
            cycle('c-1', { status: 'COMPLETED' }),
            cycle('c-2', { status: 'COMPLETED', processing_mode: 'CONTO_PROPRIO' }),
          ]),
        ),
      ),
      listSettlements: vi.fn(() => of(wrap([]))),
      previewSettlement: vi.fn(() => of(wrap(settlementPreview))),
      settle: vi.fn(() => of(wrap({}))),
      transfer: vi.fn(() =>
        of(wrap({ movement: movement('m-1'), downgraded: true, from: tank('1'), to: tank('2') })),
      ),
      listMovements: vi.fn(() =>
        of(wrap([movement('m-1'), movement('m-2', { progressive: 2 })], pageMeta)),
      ),
      getAlerts: vi.fn(() => of(wrap({ overdue: 1, due_soon: 0, items: [] }))),
      transmit: vi.fn(() =>
        of(wrap({ accepted: true, protocol: 'SBX-1', transmitted: 2, skipped: [], message: null })),
      ),
      listByproducts: vi.fn(() => of(wrap([], pageMeta))),
      recordByproduct: vi.fn(() => of(wrap({}))),
    };
    TestBed.configureTestingModule({
      providers: [
        OliveDashboardStore,
        OliveLookupStore,
        OliveSettlementStore,
        OliveSianStore,
        OliveTankStore,
        { provide: OliveMillApiService, useValue: api },
      ],
    });
  });

  it('loads the constants and the tanks of the lookups once', async () => {
    const lookup = TestBed.inject(OliveLookupStore);

    await lookup.load();
    await lookup.load();

    expect(api['listTanks']).toHaveBeenCalledTimes(1);
    expect(lookup.tanks()).toHaveLength(2);
    expect(lookup.constants().coldMaxC).toBe(27);
    expect(lookup.constants().serviceVatRate).toBe(22);
  });

  it('loads the campaign statistics of a year', async () => {
    const store = TestBed.inject(OliveDashboardStore);

    await store.load(2027);

    expect(api['getStats']).toHaveBeenCalledWith(2027);
    expect(store.stats()?.olives_milled_quintals).toBe(120);
    expect(store.error()).toBeNull();
  });

  it('keeps the translated error when the dashboard cannot load', async () => {
    api['getStats'].mockReturnValueOnce(problem('unknown', {}, 500));
    const store = TestBed.inject(OliveDashboardStore);

    await store.load(null);

    expect(store.stats()).toBeNull();
    expect(store.error()).toBe('oliveMill.error.unknown');
  });

  it('lists the cycles to settle without the own-account ones', async () => {
    const store = TestBed.inject(OliveSettlementStore);

    await store.load();

    expect(store.completed().map((item) => item.id)).toEqual(['c-1']);
  });

  it('previews a settlement and keeps the refusal of a bad one', async () => {
    const store = TestBed.inject(OliveSettlementStore);
    const payload = {
      tariff_mode: 'PER_KG_OIL' as const,
      tariff_value: 1,
      settlement_mode: 'FULL_IN_KIND_MOLENDA' as const,
    };

    await store.simulate('c-1', payload);
    expect(store.preview()?.calculation.cash_direction).toBe('mill_pays');
    expect(store.previewError()).toBeNull();

    api['previewSettlement'].mockReturnValueOnce(
      problem('retained_exceeds_available', { retained: 90, available: 60 }),
    );
    await store.simulate('c-1', payload);

    expect(store.preview()).toBeNull();
    expect(store.previewError()?.errorKey).toBe('oliveMill.error.retained_exceeds_available');
    expect(store.previewError()?.params).toEqual({ retained: '90', available: '60' });
  });

  it('settles and reports the refusal as an outcome instead of throwing', async () => {
    const store = TestBed.inject(OliveSettlementStore);
    const payload = {
      tariff_mode: 'FLAT_FEE' as const,
      tariff_value: 50,
      settlement_mode: 'CASH_OR_BANK' as const,
    };

    expect((await store.settle('c-1', payload)).ok).toBe(true);

    api['settle'].mockReturnValueOnce(problem('cycle_already_settled'));
    const outcome = await store.settle('c-1', payload);

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('oliveMill.error.cycle_already_settled');
  });

  it('keeps the transfer result with the downgrade flag', async () => {
    const store = TestBed.inject(OliveTankStore);

    const outcome = await store.transfer({ from_tank_id: '1', to_tank_id: '2', quantity_kg: 10 });

    expect(outcome.ok).toBe(true);
    expect(store.lastTransfer()?.downgraded).toBe(true);

    api['transfer'].mockReturnValueOnce(
      problem('dop_igp_mixing', { tank: 'DOP', incoming: 'EVO' }),
    );
    const refused = await store.transfer({ from_tank_id: '1', to_tank_id: '2', quantity_kg: 10 });

    expect(refused.errorKey).toBe('oliveMill.error.dop_igp_mixing');
    expect(refused.params).toEqual({ tank: 'DOP', incoming: 'EVO' });
  });

  it('loads the register with the alerts and transmits the selection', async () => {
    const store = TestBed.inject(OliveSianStore);

    await store.load({ pending: true });
    expect(api['listMovements']).toHaveBeenCalledWith({ per_page: 25, pending: true });
    expect(store.movements()).toHaveLength(2);
    expect(store.alerts()?.overdue).toBe(1);

    const outcome = await store.transmit({ movement_ids: ['m-1', 'm-2'] });

    expect(outcome.ok).toBe(true);
    expect(api['transmit']).toHaveBeenCalledWith({ movement_ids: ['m-1', 'm-2'] });
    expect(store.lastTransmission()?.protocol).toBe('SBX-1');
  });

  it('records a by-product and answers the spreading limit refusal', async () => {
    const store = TestBed.inject(OliveSianStore);
    const payload = {
      byproduct_type: 'ACQUE_VEGETAZIONE' as const,
      movement_date: '2027-11-03',
      quantity: 400,
    };

    expect((await store.recordByproduct(payload)).ok).toBe(true);

    api['recordByproduct'].mockReturnValueOnce(
      problem('spreading_limit_exceeded', { per_hectare: 80, limit: 50 }),
    );
    const refused = await store.recordByproduct(payload);

    expect(refused.errorKey).toBe('oliveMill.error.spreading_limit_exceeded');
  });

  it('builds fixtures that match the model', () => {
    expect(delivery('1').net_weight_kg).toBe('780.000');
  });
});
