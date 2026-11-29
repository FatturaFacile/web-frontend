import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BeekeepingApiService } from '@core';
import { ComplianceStore } from './compliance.store';
import { backwardTrace, batch, wrap } from './beekeeping.testing';
import {
  emptyMovementForm,
  emptyTreatmentForm,
  movementPayloadOf,
  treatmentPayloadOf,
} from './beekeeping.util';
import { HoneyStore } from './honey.store';
import { TaxStore } from './tax.store';
import { VarroaStore } from './varroa.store';

const problem = (code: string, context: Record<string, string | number> = {}) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code, context } }));

describe('VarroaStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof VarroaStore>;

  beforeEach(() => {
    api = {
      listTreatments: vi.fn(() =>
        of(
          wrap([
            { id: 't-1', withdrawal_active: true },
            { id: 't-2', withdrawal_active: false },
          ]),
        ),
      ),
      getApiaryLocks: vi.fn(() =>
        of(
          wrap([
            {
              hive_id: 'h-1',
              hive_code: 'H-1',
              until: '2026-07-10',
              product: 'amitraz',
              days_left: 25,
            },
          ]),
        ),
      ),
      createTreatment: vi.fn(() => of(wrap({ id: 't-3' }))),
      listVarroaCounts: vi.fn(() => of(wrap([{ id: 'c-1' }]))),
      createVarroaCount: vi.fn(() => of(wrap({ id: 'c-2' }))),
      downloadDocument: vi.fn(() => of(new Blob(['pdf']))),
    };
    TestBed.configureTestingModule({
      providers: [VarroaStore, { provide: BeekeepingApiService, useValue: api }],
    });
    store = TestBed.inject(VarroaStore);
  });

  it('loads the register of the year and tells the treatments still in withdrawal', async () => {
    await store.load();

    expect(api['listTreatments']).toHaveBeenCalledWith({
      apiary_id: null,
      year: new Date().getFullYear(),
    });
    expect(api['getApiaryLocks']).not.toHaveBeenCalled();
    expect(store.treatments()).toHaveLength(2);
    expect(store.activeTreatments().map((treatment) => treatment.id)).toEqual(['t-1']);
  });

  it('reads the locks of the chosen apiary and applies the filters', async () => {
    await store.setFilters({ apiaryId: 'a-1', year: 2025 });

    expect(api['listTreatments']).toHaveBeenCalledWith({ apiary_id: 'a-1', year: 2025 });
    expect(api['getApiaryLocks']).toHaveBeenCalledWith('a-1');
    expect(store.locks()[0].days_left).toBe(25);
  });

  it('registers a treatment and reads the register again', async () => {
    const result = await store.register(
      treatmentPayloadOf({ ...emptyTreatmentForm(), apiary_id: 'a-1' }),
    );

    expect(result.ok).toBe(true);
    expect(api['createTreatment']).toHaveBeenCalledWith(
      expect.objectContaining({ apiary_id: 'a-1', whole_apiary: true }),
    );
    expect(api['listTreatments']).toHaveBeenCalledTimes(1);
  });

  it('records a mite drop count and reads the counts of the hive again', async () => {
    const result = await store.addCount({
      hive_id: 'h-1',
      treatment_id: null,
      counted_on: '2026-06-14',
      count_type: 'natural',
      mites_per_day: 7.5,
    });

    expect(result.ok).toBe(true);
    expect(api['listVarroaCounts']).toHaveBeenCalledWith('h-1');
    expect(store.counts()).toHaveLength(1);
  });

  it('downloads the official register of the year', async () => {
    const result = await store.downloadRegister('de');

    expect(api['downloadDocument']).toHaveBeenCalledWith('varroa-register', {
      year: new Date().getFullYear(),
      apiary_id: null,
      locale: 'de',
    });
    expect(result.value).toBeInstanceOf(Blob);
  });

  it('answers the refusal of a partial treatment without hives', async () => {
    api['createTreatment'].mockReturnValue(problem('treatment_hives_required'));

    const result = await store.register(
      treatmentPayloadOf({ ...emptyTreatmentForm(), apiary_id: 'a-1', whole_apiary: false }),
    );

    expect(result.errorKey).toBe('beekeeping.error.treatment_hives_required');
    expect(api['listTreatments']).not.toHaveBeenCalled();
  });
});

describe('ComplianceStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof ComplianceStore>;

  beforeEach(() => {
    api = {
      listCensus: vi.fn(() => of(wrap([{ id: 'c-1' }]))),
      listMovements: vi.fn(() => of(wrap([{ id: 'm-1' }, { id: 'm-2' }]))),
      generateCensus: vi.fn(() => of(wrap({ id: 'c-2' }))),
      submitCensus: vi.fn(() => of(wrap({ id: 'c-1' }))),
      exportCensus: vi.fn(() => of(new Blob(['csv']))),
      createMovement: vi.fn(() => of(wrap({ id: 'm-3' }))),
      changeMovementStatus: vi.fn(() => of(wrap({ id: 'm-1' }))),
      downloadDocument: vi.fn(() => of(new Blob(['pdf']))),
    };
    TestBed.configureTestingModule({
      providers: [ComplianceStore, { provide: BeekeepingApiService, useValue: api }],
    });
    store = TestBed.inject(ComplianceStore);
  });

  it('loads the census declarations and the movements', async () => {
    await store.load();

    expect(store.census()).toHaveLength(1);
    expect(store.movements()).toHaveLength(2);
  });

  it('generates a census and reloads', async () => {
    const result = await store.generateCensus(2026, 'IT');

    expect(result.ok).toBe(true);
    expect(api['generateCensus']).toHaveBeenCalledWith(2026, 'IT');
    expect(api['listCensus']).toHaveBeenCalledTimes(1);
  });

  it('refuses to change a census that was already submitted', async () => {
    api['submitCensus'].mockReturnValue(problem('census_submitted'));

    const result = await store.submitCensus('c-1', 'VETINFO-1');

    expect(result.errorKey).toBe('beekeeping.error.census_submitted');
  });

  it('exports the census in a format and prints the PDF', async () => {
    expect((await store.exportCensus('c-1', 'xml')).value).toBeInstanceOf(Blob);
    expect(api['exportCensus']).toHaveBeenCalledWith('c-1', 'xml');

    await store.downloadCensusPdf('c-1', 'fr');
    expect(api['downloadDocument']).toHaveBeenCalledWith('census/c-1', { locale: 'fr' });
  });

  it('plans a movement, changes its status and prints its document', async () => {
    const payload = movementPayloadOf({
      ...emptyMovementForm(),
      origin_apiary_id: 'a-1',
      destination_label: 'Valle',
      target_flora: 'acacia',
    });

    expect((await store.createMovement(payload)).ok).toBe(true);
    expect((await store.changeStatus('m-1', 'in_transit')).ok).toBe(true);
    expect(api['changeMovementStatus']).toHaveBeenCalledWith('m-1', 'in_transit');

    await store.downloadMovementDocument('m-1', 'it');
    expect(api['downloadDocument']).toHaveBeenCalledWith('movements/m-1', { locale: 'it' });
  });

  it('keeps the quantity the origin apiary holds in the refusal', async () => {
    api['createMovement'].mockReturnValue(
      problem('movement_quantity_exceeds_hives', { available: 4 }),
    );

    const result = await store.createMovement(
      movementPayloadOf({
        ...emptyMovementForm(),
        origin_apiary_id: 'a-1',
        destination_label: 'Valle',
        target_flora: 'acacia',
        quantity: 50,
      }),
    );

    expect(result.errorKey).toBe('beekeeping.error.movement_quantity_exceeds_hives');
    expect(result.context['available']).toBe(4);
  });
});

describe('HoneyStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof HoneyStore>;

  beforeEach(() => {
    api = {
      listIntakes: vi.fn(() =>
        of(
          wrap([
            { id: 'i-1', extraction_batch_id: null },
            { id: 'i-2', extraction_batch_id: 'b-1' },
          ]),
        ),
      ),
      listBatches: vi.fn(() => of(wrap([batch('b-1')]))),
      createIntake: vi.fn(() => of(wrap({ id: 'i-3' }))),
      createBatch: vi.fn(() => of(wrap(batch('b-2')))),
      saveAnalysis: vi.fn(() => of(wrap(batch('b-1')))),
      createJarringRun: vi.fn(() => of(wrap({ id: 'j-1' }))),
      traceBackward: vi.fn(() => of(wrap(backwardTrace))),
      traceForward: vi.fn(() => of(wrap({ direction: 'forward', batches: [] }))),
      downloadDocument: vi.fn(() => of(new Blob(['pdf']))),
    };
    TestBed.configureTestingModule({
      providers: [HoneyStore, { provide: BeekeepingApiService, useValue: api }],
    });
    store = TestBed.inject(HoneyStore);
  });

  it('loads the intakes and the batches and tells the supers still to extract', async () => {
    await store.load();

    expect(store.batches()).toHaveLength(1);
    expect(store.pendingIntakes().map((intake) => intake.id)).toEqual(['i-1']);
  });

  it('records an intake, creates a batch and saves the analysis, reloading each time', async () => {
    await store.addIntake({} as never);
    await store.createBatch({} as never);
    await store.saveAnalysis('b-1', {} as never);

    expect(api['listBatches']).toHaveBeenCalledTimes(3);
  });

  it('keeps the withdrawal that blocks a harvest in the refusal', async () => {
    api['createIntake'].mockReturnValue(
      problem('harvest_blocked_by_withdrawal', { until: '2026-07-10', hives: 'H-1' }),
    );

    const result = await store.addIntake({} as never);

    expect(result.errorKey).toBe('beekeeping.error.harvest_blocked_by_withdrawal');
    expect(result.context['until']).toBe('2026-07-10');
    expect(api['listBatches']).not.toHaveBeenCalled();
  });

  it('jars honey and answers the refusal of an exhausted batch', async () => {
    expect((await store.jar('b-1', {} as never)).ok).toBe(true);

    api['createJarringRun'].mockReturnValue(problem('batch_exhausted', { remaining: '10.00' }));
    const result = await store.jar('b-1', {} as never);

    expect(result.errorKey).toBe('beekeeping.error.batch_exhausted');
    expect(result.context['remaining']).toBe('10.00');
  });

  it('traces a jar lot back and keeps the tree', async () => {
    const result = await store.traceBackward(' HNY-2026-ACA-001-500-01 ');

    expect(api['traceBackward']).toHaveBeenCalledWith('HNY-2026-ACA-001-500-01');
    expect(result.ok).toBe(true);
    expect(store.trace()?.batch?.lot_code).toBe('HNY-2026-ACA-001');

    store.clearTrace();
    expect(store.trace()).toBeNull();
  });

  it('clears the tree when an unknown lot is traced', async () => {
    await store.traceBackward('HNY-2026-ACA-001-500-01');
    api['traceBackward'].mockReturnValue(problem('jar_lot_not_found'));

    const result = await store.traceBackward('NOPE');

    expect(result.errorKey).toBe('beekeeping.error.jar_lot_not_found');
    expect(store.trace()).toBeNull();
  });

  it('traces forward from an apiary and downloads the label and the HACCP sheet', async () => {
    await store.traceForward('apiary', 'a-1');
    expect(api['traceForward']).toHaveBeenCalledWith('apiary', 'a-1');

    await store.downloadLabel('j-1', 'it');
    expect(api['downloadDocument']).toHaveBeenCalledWith('jarring-runs/j-1/label', {
      locale: 'it',
    });
    await store.downloadHaccp('b-1', 'en');
    expect(api['downloadDocument']).toHaveBeenCalledWith('batches/b-1/haccp', { locale: 'en' });
  });
});

describe('TaxStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof TaxStore>;

  beforeEach(() => {
    api = {
      getTaxProfile: vi.fn(() =>
        of(
          wrap({
            country: 'IT',
            regime: 'special_agricultural',
            compensation_overrides: {},
            annual_turnover: '0.00',
            compensation_defaults: { honey: 8.8 },
          }),
        ),
      ),
      saveTaxProfile: vi.fn(() =>
        of(
          wrap({
            country: 'IT',
            regime: 'ordinary',
            compensation_overrides: {},
            annual_turnover: '0.00',
            compensation_defaults: { honey: 8.8 },
          }),
        ),
      ),
      quoteTax: vi.fn(() =>
        of(
          wrap({
            country: 'IT',
            rate: 8.8,
            net: 1000,
            vat: 88,
            gross: 1088,
            notes: ['it_special_agricultural'],
          }),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: [TaxStore, { provide: BeekeepingApiService, useValue: api }],
    });
    store = TestBed.inject(TaxStore);
  });

  it('loads the profile of a country', async () => {
    await store.loadProfile('IT');

    expect(api['getTaxProfile']).toHaveBeenCalledWith('IT');
    expect(store.profile()?.regime).toBe('special_agricultural');
  });

  it('saves the profile and keeps the saved one', async () => {
    await store.loadProfile('IT');
    const result = await store.saveProfile({
      country: 'IT',
      regime: 'ordinary',
      annual_turnover: null,
      compensation_overrides: null,
    });

    expect(result.ok).toBe(true);
    expect(store.profile()?.regime).toBe('ordinary');
  });

  it('keeps the profile when saving is refused', async () => {
    await store.loadProfile('IT');
    api['saveTaxProfile'].mockReturnValue(problem('tax_regime_invalid'));

    const result = await store.saveProfile({
      country: 'IT',
      regime: 'standard',
      annual_turnover: null,
      compensation_overrides: null,
    });

    expect(result.errorKey).toBe('beekeeping.error.tax_regime_invalid');
    expect(store.profile()?.regime).toBe('special_agricultural');
  });

  it('quotes the VAT of a sale', async () => {
    const result = await store.requestQuote({
      country: 'IT',
      product_kind: 'honey',
      sale_channel: 'direct',
      net_amount: 1000,
    });

    expect(result.ok).toBe(true);
    expect(store.quote()?.vat).toBe(88);
  });
});
