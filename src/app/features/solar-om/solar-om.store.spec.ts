import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SolarOmApiService } from '@core';
import { SolarOmStore } from './solar-om.store';
import {
  lookups,
  mapModule,
  obligation,
  plant,
  portfolio,
  soiling,
  thermoMap,
  twin,
  wrap,
} from './solar-om.testing';

const refused = (code: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code } }));

describe('SolarOmStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof SolarOmStore>;

  beforeEach(() => {
    api = {
      getLookups: vi.fn(() => of(wrap(lookups))),
      getPortfolio: vi.fn(() => of(wrap(portfolio))),
      listPlants: vi.fn(() => of(wrap([plant('p-1'), plant('p-2')]))),
      getTwin: vi.fn(() => of(wrap(twin))),
      listModules: vi.fn(() => of(wrap([mapModule(1)]))),
      getSeries: vi.fn(() => of(wrap({ points: [] }))),
      compute: vi.fn(() => of(wrap({ days: 3 }))),
      listInspections: vi.fn(() => of(wrap([{ id: 'ins-1' }, { id: 'ins-0' }]))),
      importInspection: vi.fn(() => of(wrap({ defects: 2 }))),
      getThermoMap: vi.fn(() => of(wrap(thermoMap))),
      getDefect: vi.fn(() => of(wrap({ id: 'def-2' }))),
      createWorkOrder: vi.fn(() => of(wrap({ id: 'wo-1' }))),
      generateRmaDossier: vi.fn(() => of(wrap({}))),
      getSoiling: vi.fn(() => of(wrap(soiling))),
      listCampaigns: vi.fn(() => of(wrap([]))),
      createCampaign: vi.fn(() => of(wrap({ id: 'c-1' }))),
      planCampaign: vi.fn(() => of(wrap({ id: 'c-1' }))),
      executeCampaign: vi.fn(() => of(wrap({ id: 'c-1' }))),
      certifyCampaign: vi.fn(() => of(wrap({ id: 'c-1' }))),
      listCompliance: vi.fn(() => of(wrap([obligation('k-1')]))),
      generateCompliance: vi.fn(() => of(wrap({ created: 4 }))),
      completeCompliance: vi.fn(() => of(wrap(obligation('k-1')))),
      submitCompliance: vi.fn(() => of(wrap(obligation('k-1')))),
      getAdmDeclaration: vi.fn(() => of(wrap({ year: 2026 }))),
      exportAdmDeclaration: vi.fn(() => of(new Blob(['csv']))),
      createInvoice: vi.fn(() => of(wrap({ invoice_id: 'inv-1', amount: 100 }))),
    };
    TestBed.configureTestingModule({
      providers: [SolarOmStore, { provide: SolarOmApiService, useValue: api }],
    });
    store = TestBed.inject(SolarOmStore);
  });

  it('reads the lookups once', async () => {
    await store.loadLookups();
    await store.loadLookups();

    expect(store.lookups()?.thresholds.expiring_soon_days).toBe(60);
    expect(api['getLookups']).toHaveBeenCalledTimes(1);
  });

  it('loads the portfolio with the filters', async () => {
    await store.loadPortfolio({ country: 'IT' });

    expect(api['getPortfolio']).toHaveBeenCalledWith({ country: 'IT' });
    expect(store.portfolio()?.kpis.plants).toBe(2);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('reports a failed read with the key of the problem code', async () => {
    api['getPortfolio'].mockReturnValue(refused('generic', 500));

    await store.loadPortfolio();

    expect(store.error()).toBe('solarOm.error.generic');
    expect(store.loading()).toBe(false);
  });

  it('picks the first plant and keeps the one already chosen', async () => {
    await store.loadPlants();
    expect(store.plantId()).toBe('p-1');
    expect(store.plant()?.name).toBe('Plant p-1');

    store.selectPlant('p-2');
    await store.loadPlants();

    expect(store.plantId()).toBe('p-2');
  });

  it('clears everything of the previous plant when another one is selected', async () => {
    await store.loadPlants();
    await store.loadTwin();
    await store.loadSoiling();
    await store.loadCompliance();
    await store.openString('s-1');

    store.selectPlant('p-2');

    expect(store.twin()).toBeNull();
    expect(store.soiling()).toBeNull();
    expect(store.compliance()).toEqual([]);
    expect(store.modules()).toEqual([]);
    expect(store.modulesStringId()).toBeNull();
  });

  it('does not call the API for a plant-bound read without a plant', async () => {
    await store.loadTwin();
    await store.loadMap();
    await store.loadSoiling();

    expect(api['getTwin']).not.toHaveBeenCalled();
    expect(api['getThermoMap']).not.toHaveBeenCalled();
    expect(api['getSoiling']).not.toHaveBeenCalled();
    expect(store.twin()).toBeNull();
  });

  it('loads the series of the selected range', async () => {
    store.selectPlant('p-1');
    store.setRange('2026-11-01', '2026-11-28');

    await store.loadSeries();

    expect(api['getSeries']).toHaveBeenCalledWith('p-1', '2026-11-01', '2026-11-28');
    expect(store.series()).not.toBeNull();
  });

  it('selects the latest inspection and maps it', async () => {
    store.selectPlant('p-1');

    await store.loadInspections();
    expect(store.inspectionId()).toBe('ins-1');

    await store.loadMap('inv-1');
    expect(api['getThermoMap']).toHaveBeenCalledWith('p-1', {
      inspection_id: 'ins-1',
      inverter_id: 'inv-1',
    });
    expect(store.map()?.counts.hot_spot).toBe(1);
  });

  it('opens and closes a defect', async () => {
    await store.openDefect('def-2');
    expect(store.defect()).toEqual({ id: 'def-2' });

    store.closeDefect();
    expect(store.defect()).toBeNull();
  });

  it('recomputes the metrics and reloads the series and the twin', async () => {
    store.selectPlant('p-1');

    const result = await store.recompute();

    expect(result.ok).toBe(true);
    expect(api['compute']).toHaveBeenCalled();
    expect(api['getSeries']).toHaveBeenCalled();
    expect(api['getTwin']).toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('reloads the inspections and the map after a report import', async () => {
    store.selectPlant('p-1');

    const result = await store.importReport({ inspected_on: '2026-11-16' } as never);

    expect(result.ok).toBe(true);
    expect(result.value).toEqual({ defects: 2 });
    expect(api['listInspections']).toHaveBeenCalled();
    expect(api['getThermoMap']).toHaveBeenCalled();
  });

  it('keeps the screen as it is and answers the code of a refused import', async () => {
    store.selectPlant('p-1');
    api['importInspection'].mockReturnValue(refused('thermography_defect_type_invalid'));

    const result = await store.importReport({} as never);

    expect(result.ok).toBe(false);
    expect(result.errorKey).toBe('solarOm.error.thermography_defect_type_invalid');
    expect(api['listInspections']).not.toHaveBeenCalled();
    expect(store.saving()).toBe(false);
  });

  it('refreshes the defect after the work order and after the RMA dossier', async () => {
    await store.createWorkOrder('def-2');
    await store.generateRma('def-2');

    expect(api['getDefect']).toHaveBeenCalledTimes(2);
  });

  it('answers the refusal of a work order for a defect already claimed', async () => {
    api['createWorkOrder'].mockReturnValue(refused('defect_work_order_exists', 409));

    const result = await store.createWorkOrder('def-2');

    expect(result.errorKey).toBe('solarOm.error.defect_work_order_exists');
    expect(api['getDefect']).not.toHaveBeenCalled();
  });

  it.each([
    [
      'createCampaign',
      (s: typeof store) => s.createCampaign({ campaign_type: 'panel_washing' } as never),
    ],
    [
      'executeCampaign',
      (s: typeof store) => s.executeCampaign('c-1', { executed_on: '2026-12-02' } as never),
    ],
  ])('reloads the campaigns and the soiling after %s', async (_name, run) => {
    store.selectPlant('p-1');

    const result = await run(store);

    expect(result.ok).toBe(true);
    expect(api['listCampaigns']).toHaveBeenCalledWith({ plant_id: 'p-1' });
    expect(api['getSoiling']).toHaveBeenCalledWith('p-1');
  });

  it('reloads the campaigns after planning and certifying', async () => {
    await store.planCampaign('c-1', '2026-12-02');
    await store.certifyCampaign('c-1');

    expect(api['listCampaigns']).toHaveBeenCalledTimes(2);
  });

  it('answers the refusal of a certification of a campaign that was not executed', async () => {
    api['certifyCampaign'].mockReturnValue(refused('campaign_not_executed'));

    const result = await store.certifyCampaign('c-1');

    expect(result.ok).toBe(false);
    expect(result.errorKey).toBe('solarOm.error.campaign_not_executed');
    expect(api['listCampaigns']).not.toHaveBeenCalled();
  });

  it('loads the calendar with the status filter and the completed ones on request', async () => {
    store.selectPlant('p-1');

    await store.loadCompliance('overdue', true);

    expect(api['listCompliance']).toHaveBeenCalledWith({
      plant_id: 'p-1',
      status: 'overdue',
      include_completed: true,
    });
    expect(store.compliance()).toHaveLength(1);
  });

  it('reloads the calendar after generating, completing and submitting', async () => {
    store.selectPlant('p-1');

    await store.generateCompliance();
    await store.completeCompliance('k-1', { completed_on: '2026-11-10' } as never);
    await store.submitCompliance('k-1', 'ADM-1');

    expect(api['listCompliance']).toHaveBeenCalledTimes(3);
    expect(api['submitCompliance']).toHaveBeenCalledWith('k-1', 'ADM-1');
  });

  it('loads the ADM declaration and exports it as a file', async () => {
    await store.loadAdm('p-1', 2026);
    const exported = await store.exportAdm('p-1', 2026);

    expect(store.adm()).toEqual({ year: 2026 });
    expect(exported.ok).toBe(true);
    expect(exported.value).toBeInstanceOf(Blob);
  });

  it('refreshes the campaigns and the calendar after an invoice and answers its outcome', async () => {
    const result = await store.invoice('p-1', { source: 'om_fee' } as never);

    expect(result.value).toEqual({ invoice_id: 'inv-1', amount: 100 });
    expect(api['listCampaigns']).toHaveBeenCalled();
    expect(api['listCompliance']).toHaveBeenCalled();
  });

  it('answers the refusal of an invoice without a customer', async () => {
    api['createInvoice'].mockReturnValue(refused('customer_contact_required'));

    const result = await store.invoice('p-1', { source: 'om_fee' } as never);

    expect(result.ok).toBe(false);
    expect(result.errorKey).toBe('solarOm.error.customer_contact_required');
    expect(api['listCampaigns']).not.toHaveBeenCalled();
  });
});
