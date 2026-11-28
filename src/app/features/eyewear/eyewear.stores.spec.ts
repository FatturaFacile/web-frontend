import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EyewearApiService, InventoryApiService } from '@core';
import {
  EwBagsStore,
  EwBomStore,
  EwCollectionStore,
  EwComplianceStore,
  EwDashboardStore,
  EwLookupStore,
  EwLotsStore,
  EwTradeFairStore,
} from './eyewear.stores';
import {
  bag,
  bomMatrix,
  bomRule,
  catalog,
  explosion,
  lot,
  model,
  orderPreview,
  pageMeta,
  popRule,
  record,
  reference,
  stats,
  variant,
  wipRow,
  wrap,
} from './eyewear.testing';

const problem = (code: string, context: Record<string, string | number> = {}, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, context } }));

describe('eyewear stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getStats: vi.fn(() => of(wrap(stats()))),
      getWorkInProgress: vi.fn(() => of(wrap([wipRow('w-1')]))),
      getReference: vi.fn(() => of(wrap(reference()))),
      listModels: vi.fn(() => of(wrap([model('m-1')], pageMeta))),
      getModel: vi.fn(() => of(wrap(model('m-1')))),
      saveModel: vi.fn(() => of(wrap(model('m-1')))),
      deleteModel: vi.fn(() => of(wrap(null))),
      addCaliber: vi.fn(() => of(wrap({}))),
      deleteCaliber: vi.fn(() => of(wrap(null))),
      saveColorway: vi.fn(() => of(wrap({}))),
      deleteColorway: vi.fn(() => of(wrap(null))),
      listVariants: vi.fn(() => of(wrap([variant('v-1')], pageMeta))),
      generateVariants: vi.fn(() => of(wrap({ created: 6, existing: 2, variants: [] }))),
      laserPreview: vi.fn(() =>
        of(wrap({ left: 'L | 52□18-145', right: 'R', caliber: '52□18-145', sku: 'A-1' })),
      ),
      updateVariant: vi.fn(() => of(wrap(variant('v-1', { stock_on_hand: 3 })))),
      listBomRules: vi.fn(() => of(wrap([bomRule('r-1')]))),
      getBomMatrix: vi.fn(() => of(wrap(bomMatrix()))),
      saveBomRule: vi.fn(() => of(wrap(bomRule('r-2')))),
      deleteBomRule: vi.fn(() => of(wrap(null))),
      listLots: vi.fn(() => of(wrap([lot('l-1')], pageMeta))),
      getLot: vi.fn(() => of(wrap(lot('l-1')))),
      explodeLot: vi.fn(() => of(wrap(explosion()))),
      launchLot: vi.fn(() => of(wrap(lot('l-2')))),
      transferStage: vi.fn(() =>
        of(
          wrap({
            transfer: lot('l-1').transfers[0],
            stage: lot('l-1').stages[1],
            next_stage: lot('l-1').stages[2],
            lot: lot('l-1'),
            over_scrap: true,
          }),
        ),
      ),
      listBags: vi.fn(() => of(wrap([bag('b-1')], pageMeta))),
      getBag: vi.fn(() => of(wrap(bag('b-1')))),
      assignBag: vi.fn(() => of(wrap(bag('b-2')))),
      reconcileBag: vi.fn(() =>
        of(
          wrap({
            bag: bag('b-1', { status: 'RECONCILED' }),
            summary: {
              counts: {},
              returned: 2,
              outlet: 1,
              missing: 1,
              missing_cents: 8500,
              sold: 0,
              open: 0,
            },
            invoice_id: 'inv-1',
          }),
        ),
      ),
      getCatalog: vi.fn(() => of(wrap(catalog()))),
      lookupBarcode: vi.fn(() => of(wrap(variant('v-1')))),
      previewOrder: vi.fn(() => of(wrap(orderPreview()))),
      listOrders: vi.fn(() => of(wrap([]))),
      submitOrder: vi.fn(() => of(wrap({ id: 'o-1', reference: 'ORD-2028-0001' }))),
      listPopRules: vi.fn(() => of(wrap([popRule('p-1')]))),
      savePopRule: vi.fn(() => of(wrap(popRule('p-2', { is_global: false })))),
      deletePopRule: vi.fn(() => of(wrap(null))),
      listCompliance: vi.fn(() => of(wrap([record('d-1')]))),
      getCompliance: vi.fn(() => of(wrap(record('d-1')))),
      generateCompliance: vi.fn(() => of(wrap(record('d-2')))),
    };
    TestBed.configureTestingModule({
      providers: [
        EwDashboardStore,
        EwLookupStore,
        EwCollectionStore,
        EwBomStore,
        EwLotsStore,
        EwBagsStore,
        EwTradeFairStore,
        EwComplianceStore,
        { provide: EyewearApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: vi.fn(() => of({ data: [] })) },
        },
      ],
    });
  });

  it('loads the dashboard figures and the work in progress, and keeps the translated error on failure', async () => {
    const store = TestBed.inject(EwDashboardStore);
    await store.load();
    expect(store.stats()?.open_lots).toBe(3);
    expect(store.wip()).toHaveLength(1);

    api['getStats'].mockReturnValueOnce(problem('unknown', {}, 500));
    await store.load();
    expect(store.error()).toBe('eyewear.error.unknown');
  });

  it('loads the reference and the models once', async () => {
    const store = TestBed.inject(EwLookupStore);
    await store.load();
    await store.load();

    expect(api['getReference']).toHaveBeenCalledTimes(1);
    expect(store.models()).toHaveLength(1);
    expect(store.reference()?.stages).toHaveLength(2);
  });

  it('opens a model with its variants and reloads it after a caliber is added', async () => {
    const store = TestBed.inject(EwCollectionStore);
    await store.open('m-1');
    expect(store.detail()?.calibers).toHaveLength(1);
    expect(store.variants()).toHaveLength(1);

    const outcome = await store.addCaliber({ label: '54□17-145' });
    expect(outcome.ok).toBe(true);
    expect(api['addCaliber']).toHaveBeenCalledWith('m-1', { label: '54□17-145' });
    expect(api['getModel']).toHaveBeenCalledTimes(2);
  });

  it('reports a refused caliber with its translation key', async () => {
    const store = TestBed.inject(EwCollectionStore);
    await store.open('m-1');
    api['addCaliber'].mockReturnValueOnce(problem('caliber_exists', { label: '52□18-145' }));

    const outcome = await store.addCaliber({ label: '52□18-145' });

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('eyewear.error.caliber_exists');
    expect(outcome.params).toEqual({ label: '52□18-145' });
  });

  it('generates the matrix and keeps the laser preview of a combination', async () => {
    const store = TestBed.inject(EwCollectionStore);
    await store.open('m-1');

    await store.generate({ lens_types: ['DEMO_LENS'] });
    await store.previewLaser({ colorway_id: 'c-1', caliber_id: 'k-1' });

    expect(store.lastMatrix()).toEqual({ created: 6, existing: 2 });
    expect(store.preview()?.left).toContain('52□18-145');
  });

  it('loads the rules and the matrix of a model and saves a rule against it', async () => {
    const store = TestBed.inject(EwBomStore);
    await store.load('m-1');
    expect(store.rules()).toHaveLength(1);
    expect(store.matrix()?.cells).toHaveLength(1);

    await store.save({ component_type: 'HINGE', component_code: 'H1', quantity_per_unit: 2 });
    expect(api['saveBomRule']).toHaveBeenCalledWith(
      { component_type: 'HINGE', component_code: 'H1', quantity_per_unit: 2 },
      'm-1',
      undefined,
    );

    await store.load(null);
    expect(store.rules()).toEqual([]);
  });

  it('explodes the bill of materials without launching and then launches the lot', async () => {
    const store = TestBed.inject(EwLotsStore);
    const payload = { model_id: 'm-1', colorway_id: 'c-1', caliber_id: 'k-1', quantity: 100 };

    await store.explode(payload);
    expect(store.explosion()?.shortfalls).toHaveLength(1);

    const outcome = await store.launch(payload);
    expect(outcome.ok).toBe(true);
    expect(store.explosion()).toBeNull();
    expect(store.detail()?.id).toBe('l-2');
  });

  it('keeps the refusal of a launch with insufficient stock', async () => {
    const store = TestBed.inject(EwLotsStore);
    api['launchLot'].mockReturnValueOnce(problem('material_shortfall', { count: 2 }));

    const outcome = await store.launch({
      model_id: 'm-1',
      colorway_id: 'c-1',
      caliber_id: 'k-1',
      quantity: 5,
    });

    expect(outcome.errorKey).toBe('eyewear.error.material_shortfall');
    expect(outcome.params).toEqual({ count: '2' });
  });

  it('completes a stage and keeps the result with the scrap warning', async () => {
    const store = TestBed.inject(EwLotsStore);
    await store.open('l-1');

    const outcome = await store.transfer('l-1', { stage_id: 's-2', quantity_out: 95 });

    expect(outcome.ok).toBe(true);
    expect(store.lastTransfer()?.over_scrap).toBe(true);
    expect(api['transferStage']).toHaveBeenCalledWith('l-1', { stage_id: 's-2', quantity_out: 95 });
  });

  it('assigns a bag and reconciles it keeping the summary', async () => {
    const store = TestBed.inject(EwBagsStore);
    await store.assign({
      agent_name: 'Luca',
      campaign: 'MIDO',
      campaign_year: 2028,
      items: [{ variant_id: 'v-1', quantity: 3 }],
    });
    expect(store.detail()?.id).toBe('b-2');

    const outcome = await store.reconcile('b-1', { close: true, missing_resolution: 'INVOICE' });

    expect(outcome.ok).toBe(true);
    expect(store.lastResult()?.summary.missing).toBe(1);
    expect(store.detail()?.status).toBe('RECONCILED');
  });

  it('previews the order whenever its lines change and clears it when it is empty', async () => {
    const store = TestBed.inject(EwTradeFairStore);

    await store.setLines([{ variant_id: 'v-1', quantity: 12 }]);
    expect(store.preview()?.pop.filter((rule) => rule.earned)).toHaveLength(1);
    expect(api['previewOrder']).toHaveBeenCalledWith([{ variant_id: 'v-1', quantity: 12 }]);

    await store.setLines([]);
    expect(store.preview()).toBeNull();
  });

  it('submits the order and empties the lines', async () => {
    const store = TestBed.inject(EwTradeFairStore);
    await store.setLines([{ variant_id: 'v-1', quantity: 12 }]);

    const outcome = await store.submit({ lines: store.lines() });

    expect(outcome.ok).toBe(true);
    expect(store.lastOrder()?.reference).toBe('ORD-2028-0001');
    expect(store.lines()).toEqual([]);
  });

  it('refuses a barcode that matches no variant', async () => {
    const store = TestBed.inject(EwTradeFairStore);
    api['lookupBarcode'].mockReturnValueOnce(problem('barcode_not_found', { barcode: 'X' }, 404));

    const outcome = await store.scan('X');

    expect(outcome.errorKey).toBe('eyewear.error.barcode_not_found');
  });

  it('generates a compliance record and lists the records', async () => {
    const store = TestBed.inject(EwComplianceStore);
    await store.load();
    expect(store.items()).toHaveLength(1);

    const outcome = await store.generate({ model_id: 'm-1' });

    expect(outcome.ok).toBe(true);
    expect(store.detail()?.id).toBe('d-2');
  });
});
