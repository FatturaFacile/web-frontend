import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CrmApiService,
  GcBillingResult,
  GcContract,
  GcRoute,
  GcSite,
  GcStop,
  GreenCareApiService,
  InventoryApiService,
} from '@core';
import {
  GreenCareContractsStore,
  GreenCareCrewStore,
  GreenCareDashboardStore,
  GreenCareLookupStore,
  GreenCarePlannerStore,
  GreenCareReferenceStore,
  GreenCareSitesStore,
  GreenCareTreatmentsStore,
  GreenCareWasteStore,
} from './green-care.stores';

const envelope = <T>(data: T) => of({ success: true, message: 'OK', data });

const stop = (id: string, routeId: string, overrides: Partial<GcStop> = {}): GcStop =>
  ({
    id,
    route_schedule_id: routeId,
    site_id: 's-1',
    stop_order: 1,
    planned_activities: ['mowing'],
    estimated_duration_minutes: 60,
    before_photos: [],
    after_photos: [],
    counts_toward_contract_passage: true,
    is_extra_passage: false,
    billing_status: 'included_in_contract',
    ...overrides,
  }) as GcStop;

const route = (id: string, overrides: Partial<GcRoute> = {}): GcRoute =>
  ({
    id,
    schedule_date: '2026-06-09',
    crew_team_id: 'c-1',
    weather_alert_status: 'clear',
    status: 'planned',
    stops: [stop(`${id}-st`, id)],
    ...overrides,
  }) as GcRoute;

describe('green care stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let crm: Record<string, ReturnType<typeof vi.fn>>;
  let inventory: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    crm = {};
    inventory = {};
    TestBed.configureTestingModule({
      providers: [
        { provide: GreenCareApiService, useValue: api },
        { provide: CrmApiService, useValue: crm },
        { provide: InventoryApiService, useValue: inventory },
        GreenCareReferenceStore,
        GreenCareLookupStore,
        GreenCareCrewStore,
        GreenCareDashboardStore,
        GreenCareSitesStore,
        GreenCarePlannerStore,
        GreenCareContractsStore,
        GreenCareTreatmentsStore,
        GreenCareWasteStore,
      ],
    });
  });

  it('merges the rescheduled routes into the board and keeps the summary of the run', async () => {
    api['listRoutes'] = vi.fn(() => envelope([route('r-1'), route('r-2')]));
    api['rescheduleForWeather'] = vi.fn(() =>
      envelope({
        rescheduled_stops: 1,
        affected_routes: [route('r-1', { weather_alert_status: 'rescheduled_due_to_weather' })],
        routes: [route('r-1', { weather_alert_status: 'rescheduled_due_to_weather' })],
      }),
    );
    const store = TestBed.inject(GreenCarePlannerStore);

    await store.load({ from: '2026-06-08', to: '2026-06-14' });
    const outcome = await store.reschedule({ from: '2026-06-08', to: '2026-06-14' });

    expect(outcome.ok).toBe(true);
    expect(store.lastReschedule()?.rescheduled_stops).toBe(1);
    expect(store.routes().find((item) => item.id === 'r-1')?.weather_alert_status).toBe('rescheduled_due_to_weather');
    expect(store.routes().find((item) => item.id === 'r-2')?.weather_alert_status).toBe('clear');
    expect(store.rescheduling()).toBe(false);
  });

  it('replaces the stop with the one the API returns after an intervention (passage 17 of 16 is an extra passage)', async () => {
    api['listRoutes'] = vi.fn(() => envelope([route('r-1')]));
    api['logIntervention'] = vi.fn(() =>
      envelope(stop('r-1-st', 'r-1', { is_extra_passage: true, billing_status: 'ready_to_invoice', passage_number: 17, passage_included: 16 })),
    );
    const store = TestBed.inject(GreenCarePlannerStore);
    await store.load();

    const outcome = await store.logIntervention('r-1-st', {
      checkin_at: null,
      checkout_at: null,
      checkin_gps: null,
      checkout_gps: null,
      crew_hours: [],
      machinery_hours: [],
      materials: [],
      counts_toward_contract_passage: true,
    });

    const updated = store.routes()[0].stops[0];
    expect(outcome.ok).toBe(true);
    expect(updated.is_extra_passage).toBe(true);
    expect(updated.billing_status).toBe('ready_to_invoice');
    expect(updated.passage_number).toBe(17);
  });

  it('reports the translated refusal of a failed optimisation instead of throwing', async () => {
    api['optimizeRoutes'] = vi.fn(() =>
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'no_crews_available' } })),
    );
    const store = TestBed.inject(GreenCarePlannerStore);

    const outcome = await store.optimize({ week_start: '2026-06-08' });

    expect(outcome).toMatchObject({ ok: false, errorKey: 'greenCare.error.no_crews_available' });
    expect(store.optimizing()).toBe(false);
  });

  it('keeps the invoice preview with the 4% condominium withholding and refreshes the contract after generating it', async () => {
    const billing: GcBillingResult = {
      lines: [],
      total_net: 1000,
      total_vat: 220,
      withholding: { applies: true, percent: 4, base: 1000, amount: 40, type: 'RT02', reason: 'A' },
      net_payable: 1180,
      jurisdiction: 'IT',
      condominium: { fiscal_code: '90012345678', administrator_name: 'Studio Rossi' },
      invoice_id: 'inv-1',
      invoice_status: 'draft',
    };
    const contract = { id: 'k-1', contract_number: 'GC-1' } as GcContract;
    api['listContracts'] = vi.fn(() => envelope([{ ...contract, completed_passages_count: 16 }]));
    api['previewBilling'] = vi.fn(() => envelope({ ...billing, invoice_id: null }));
    api['generateInvoice'] = vi.fn(() => envelope(billing));
    api['getContract'] = vi.fn(() => envelope({ ...contract, completed_passages_count: 17 }));
    const store = TestBed.inject(GreenCareContractsStore);
    await store.load();

    await store.previewBilling('k-1', {});
    expect(store.billing()?.withholding?.amount).toBe(40);
    expect(store.billing()?.invoice_id).toBeNull();

    await store.generateInvoice('k-1', {});
    expect(store.billing()?.invoice_id).toBe('inv-1');
    expect((store.contracts()[0] as GcContract & { completed_passages_count: number }).completed_passages_count).toBe(17);
    expect(store.billingBusy()).toBe(false);
  });

  it('keeps the licence check of the operator and clears it on request', async () => {
    api['validateLicense'] = vi.fn(() =>
      envelope({ valid: false, license: null, reason: 'operator_license_expired', jurisdiction: 'CH' }),
    );
    const store = TestBed.inject(GreenCareTreatmentsStore);

    await store.checkLicense('m-1', '2026-06-10', 's-1');
    expect(api['validateLicense']).toHaveBeenCalledWith({ operator_id: 'm-1', treatment_date: '2026-06-10', site_id: 's-1' });
    expect(store.licenseCheck()?.reason).toBe('operator_license_expired');

    store.clearLicenseCheck();
    expect(store.licenseCheck()).toBeNull();

    api['validateLicense'].mockReturnValueOnce(throwError(() => new Error('err')));
    await store.checkLicense('m-1', '2026-06-10', null);
    expect(store.licenseCheck()).toBeNull();
  });

  it('loads reference once and resets on failure', async () => {
    api['getReference'] = vi.fn(() => envelope({ waste_codes: ['200201'] }));
    const store = TestBed.inject(GreenCareReferenceStore);
    await store.load();
    await store.load();
    expect(api['getReference']).toHaveBeenCalledTimes(1);
    expect(store.loaded()).toBe(true);

    api['getReference'].mockReturnValueOnce(throwError(() => new Error('fail')));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [{ provide: GreenCareApiService, useValue: { getReference: vi.fn(() => throwError(() => new Error('fail'))) } }],
    });
    const fresh = TestBed.inject(GreenCareReferenceStore);
    await fresh.load();
    expect(fresh.loaded()).toBe(false);
    expect(fresh.reference()).toBeNull();
  });

  it('loads lookup options and handles failures', async () => {
    crm['getContacts'] = vi.fn(() =>
      of({
        data: [
          { id: 'c1', type: 'customer', company_name: 'Client A' },
          { id: 's1', type: 'supplier', company_name: 'Sup B' },
        ],
      }),
    );
    inventory['getProducts'] = vi.fn(() =>
      of({ data: [{ id: 'p1', sku: 'SKU1', name: 'Mulch', unit_measure: 'kg' }] }),
    );
    inventory['getWarehouses'] = vi.fn(() =>
      of({ data: [{ id: 'w1', code: 'W1', name: 'Main' }] }),
    );
    api['listSites'] = vi.fn(() => of({ data: [{ id: 'st1', code: 'S1', name: 'Park' }] }));

    const store = TestBed.inject(GreenCareLookupStore);
    await store.searchCustomers('Cli');
    expect(store.customers()).toEqual([{ id: 'c1', label: 'Client A' }]);
    await store.searchSuppliers('Sup');
    expect(store.suppliers()).toHaveLength(2);
    await store.searchProducts('Mul');
    expect(store.products()[0].unit).toBe('kg');
    await store.loadWarehouses();
    await store.loadWarehouses();
    expect(inventory['getWarehouses']).toHaveBeenCalledTimes(1);
    await store.loadSites();
    expect(store.sites()).toHaveLength(1);

    crm['getContacts'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.searchCustomers();
    expect(store.customers()).toEqual([]);

    crm['getContacts'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.searchSuppliers();
    expect(store.suppliers()).toEqual([]);

    inventory['getProducts'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.searchProducts();
    expect(store.products()).toEqual([]);

    inventory['getWarehouses'].mockReturnValueOnce(throwError(() => new Error('e')));
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: GreenCareApiService, useValue: api },
        { provide: CrmApiService, useValue: crm },
        { provide: InventoryApiService, useValue: inventory },
      ],
    });
    const freshLookup = TestBed.inject(GreenCareLookupStore);
    await freshLookup.loadWarehouses();
    expect(freshLookup.warehouses()).toEqual([]);

    api['listSites'].mockReturnValueOnce(throwError(() => new Error('e')));
    await store.loadSites();
    expect(store.sites()).toEqual([]);
  });

  it('manages crews and licenses in GreenCareCrewStore', async () => {
    api['listCrews'] = vi.fn(() => envelope([{ id: 'cr1', name: 'Alpha' }]));
    api['createCrew'] = vi.fn(() => envelope({ id: 'cr2' }));
    api['updateCrew'] = vi.fn(() => envelope({ id: 'cr1' }));
    api['deleteCrew'] = vi.fn(() => envelope(null));
    api['createLicense'] = vi.fn(() => envelope({ id: 'l1' }));
    api['updateLicense'] = vi.fn(() => envelope({ id: 'l1' }));
    api['deleteLicense'] = vi.fn(() => envelope(null));

    const store = TestBed.inject(GreenCareCrewStore);
    await store.load();
    await store.load();
    expect(api['listCrews']).toHaveBeenCalledTimes(1);

    expect((await store.saveCrew(null, {} as never)).ok).toBe(true);
    expect((await store.saveCrew('cr1', {} as never)).ok).toBe(true);
    expect((await store.saveLicense(null, {} as never)).ok).toBe(true);
    expect((await store.saveLicense('l1', {} as never)).ok).toBe(true);
    expect((await store.removeLicense('l1')).ok).toBe(true);
    expect((await store.removeCrew('cr1')).ok).toBe(true);
    expect(store.crews()).toEqual([]);

    api['listCrews'].mockReturnValueOnce(throwError(() => new Error('err')));
    await store.load(true);
    expect(store.loaded()).toBe(false);
  });

  it('loads dashboard and sites CRUD', async () => {
    api['getDashboard'] = vi.fn(() => envelope({ active_contracts: 5 }));
    const dash = TestBed.inject(GreenCareDashboardStore);
    await dash.load(2026);
    expect(dash.dashboard()).toEqual({ active_contracts: 5 });

    api['getDashboard'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: { code: 'dash_err' } })),
    );
    await dash.load();
    expect(dash.error()).toBe('greenCare.error.dash_err');

    const site = { id: 's1', name: 'Villa' } as GcSite;
    api['listSites'] = vi.fn(() => of({ success: true, message: 'OK', data: [site], meta: { total: 1 } }));
    api['createSite'] = vi.fn(() => envelope(site));
    api['updateSite'] = vi.fn(() => envelope({ ...site, name: 'Villa 2' }));
    api['deleteSite'] = vi.fn(() => envelope(null));

    const sites = TestBed.inject(GreenCareSitesStore);
    sites.select(site);
    await sites.load();
    expect(sites.selected()?.id).toBe('s1');
    expect((await sites.save(null, {} as never)).ok).toBe(true);
    expect((await sites.save('s1', {} as never)).ok).toBe(true);
    expect(sites.selected()?.name).toBe('Villa 2');
    expect((await sites.remove('s1')).ok).toBe(true);
    expect(sites.selected()).toBeNull();

    api['listSites'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'site_err' } })),
    );
    await sites.load();
    expect(sites.error()).toBe('greenCare.error.site_err');
  });

  it('handles remaining contract, planner, treatment, and waste store methods', async () => {
    api['listContracts'] = vi.fn(() => of({ success: true, message: 'OK', data: [{ id: 'k1' }], meta: { total: 1 } }));
    api['createContract'] = vi.fn(() => envelope({ id: 'k2' }));
    api['updateContract'] = vi.fn(() => envelope({ id: 'k1' }));
    api['deleteContract'] = vi.fn(() => envelope(null));
    api['activateContract'] = vi.fn(() => envelope({ id: 'k1', status: 'active' }));
    api['suspendContract'] = vi.fn(() => envelope({ id: 'k1', status: 'suspended' }));

    const contracts = TestBed.inject(GreenCareContractsStore);
    await contracts.load();
    expect((await contracts.save(null, {} as never)).ok).toBe(true);
    expect((await contracts.save('k1', {} as never)).ok).toBe(true);
    expect((await contracts.activate('k1')).ok).toBe(true);
    expect((await contracts.suspend('k1')).ok).toBe(true);
    contracts.clearBilling();
    expect(contracts.billing()).toBeNull();
    expect((await contracts.remove('k1')).ok).toBe(true);

    api['listContracts'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'c_err' } })),
    );
    await contracts.load();
    expect(contracts.error()).toBe('greenCare.error.c_err');

    api['listRoutes'] = vi.fn(() => envelope([route('r1'), route('r2', { stops: [stop('other-st', 'r2')] })]));
    api['refreshWeather'] = vi.fn(() => envelope(route('r1', { weather_alert_status: 'rain_warning' })));
    api['updateRoute'] = vi.fn(() => envelope(route('r1')));
    api['deleteRoute'] = vi.fn(() => envelope(null));
    api['uploadPhotos'] = vi.fn(() => envelope(stop('r1-st', 'r1')));

    const planner = TestBed.inject(GreenCarePlannerStore);
    await planner.load();
    expect((await planner.refreshWeather('r1')).ok).toBe(true);
    expect((await planner.reorder(route('r1'), ['r1-st'])).ok).toBe(true);
    expect((await planner.uploadPhotos('r1-st', 'before', [])).ok).toBe(true);
    expect((await planner.uploadPhotos('r1-missing', 'after', [])).ok).toBe(true);
    expect((await planner.removeRoute('r1')).ok).toBe(true);

    api['listRoutes'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'r_err' } })),
    );
    await planner.load();
    expect(planner.error()).toBe('greenCare.error.r_err');

    api['listTreatments'] = vi.fn(() => of({ success: true, message: 'OK', data: [{ id: 't1' }], meta: { total: 1 } }));
    api['listLicenses'] = vi.fn(() => envelope([{ id: 'l1' }]));
    api['createTreatment'] = vi.fn(() => envelope({ id: 't2' }));
    api['exportTreatmentsPdf'] = vi.fn(() => of(new Blob(['pdf'])));

    const treatments = TestBed.inject(GreenCareTreatmentsStore);
    await treatments.load();
    api['listTreatments'].mockReturnValueOnce(of({ success: true, message: 'OK', data: [] }));
    await treatments.load();
    expect(treatments.meta()).toBeNull();
    await treatments.loadLicenses();
    expect((await treatments.create({} as never)).ok).toBe(true);
    expect(await treatments.exportPdf({})).toBeInstanceOf(Blob);

    api['listTreatments'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 't_err' } })),
    );
    await treatments.load();
    expect(treatments.error()).toBe('greenCare.error.t_err');

    api['listLicenses'].mockReturnValueOnce(throwError(() => new Error('e')));
    await treatments.loadLicenses();
    expect(treatments.licenses()).toEqual([]);

    api['exportTreatmentsPdf'].mockReturnValueOnce(throwError(() => new Error('e')));
    expect(await treatments.exportPdf({})).toBeNull();

    api['listSlips'] = vi.fn(() => of({ success: true, message: 'OK', data: [{ id: 'w1' }], meta: { total: 1 } }));
    api['getSlipSummary'] = vi.fn(() => envelope({ total_kg: 120 }));
    api['createSlip'] = vi.fn(() => envelope({ id: 'w2' }));
    api['updateSlip'] = vi.fn(() => envelope({ id: 'w1' }));
    api['deleteSlip'] = vi.fn(() => envelope(null));

    const waste = TestBed.inject(GreenCareWasteStore);
    await waste.load();
    expect(waste.summary()).toEqual({ total_kg: 120 });
    api['listSlips'].mockReturnValueOnce(of({ success: true, message: 'OK', data: [] }));
    await waste.load();
    expect(waste.meta()).toBeNull();
    expect((await waste.save(null, {} as never)).ok).toBe(true);
    expect((await waste.save('w1', {} as never)).ok).toBe(true);
    expect((await waste.remove('w1')).ok).toBe(true);

    api['listSlips'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'w_err' } })),
    );
    await waste.load();
    expect(waste.error()).toBe('greenCare.error.w_err');
  });
});
