import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AdminApiService,
  CrmApiService,
  InventoryApiService,
  PoolWellnessApiService,
  ProductCatalogApiService,
  PwDosingRule,
  PwEvaluation,
  PwVisit,
  TranslateService,
} from '@core';
import { icons } from '../../icons-provider';
import {
  applyChemical,
  blankRule,
  draftOfRule,
  rulePayloadOf,
} from './pool-dosing-rule-drawer.component';
import { assetPayloadOf, blankAsset, draftOfAsset } from './pool-asset-drawer.component';
import {
  blankCampaign,
  campaignPayload,
  PoolCampaignDrawerComponent,
} from './pool-campaign-drawer.component';
import {
  blankContract,
  contractErrors,
  contractPayloadOf,
  COUNTRY_CONTRACT_DEFAULTS,
  draftOfContract,
} from './pool-contract-drawer.component';
import {
  blankInstallation,
  controllerMetadataOf,
  draftOfInstallation,
  installationErrors,
  installationPayloadOf,
} from './pool-installation-form.component';
import { PoolLsiGaugeComponent } from './pool-lsi-gauge.component';
import {
  blankConsumable,
  completionPayloadOf,
  consumablesAreValid,
  executionDraftOf,
  needsVanWarehouse,
} from './pool-visit-execution-drawer.component';
import {
  EVALUATE_DEBOUNCE_MS,
  evaluatePayloadOf,
  inputsOfReadings,
  logPayloadOf,
  PoolWellnessCalculatorComponent,
} from './pool-wellness-calculator.component';
import {
  contractFilters,
  PoolWellnessContractsComponent,
  visitProgress,
} from './pool-wellness-contracts.component';
import { PoolWellnessDashboardComponent } from './pool-wellness-dashboard.component';
import { PoolWellnessInstallationDetailComponent } from './pool-wellness-installation-detail.component';
import {
  activeFilterValue,
  PoolWellnessInstallationsComponent,
} from './pool-wellness-installations.component';
import {
  blankEntry,
  entryNeedsQuantity,
  entryPayloadOf,
  MANUAL_ENTRY_TYPES,
  PoolWellnessRegisterComponent,
  registerExportFilters,
  registerFilters,
} from './pool-wellness-register.component';
import {
  PoolWellnessVisitsComponent,
  reschedulePayload,
  visitFilters,
} from './pool-wellness-visits.component';
import {
  PoolWellnessCalculatorStore,
  PoolWellnessContractsStore,
  PoolWellnessDashboardStore,
  PoolWellnessInstallationsStore,
  PoolWellnessRegisterStore,
  PoolWellnessVisitsStore,
} from './pool-wellness.stores';
import {
  asset,
  billingGroups,
  campaignPreview,
  chemistryLog,
  contract,
  dashboard,
  dictionary,
  evaluation,
  installation,
  pageMeta,
  registerData,
  rule,
  translateSpy,
  visit,
  visitReport,
  weeklyRoute,
  wrap,
} from './pool-wellness.testing';

describe('pool wellness screens', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {
      getDictionary: vi.fn(() => of(wrap(dictionary()))),
      getDashboard: vi.fn(() => of(wrap(dashboard()))),
      getWeeklyRoute: vi.fn(() => of(wrap(weeklyRoute()))),
      previewCampaign: vi.fn(() => of(wrap(campaignPreview()))),
      createCampaign: vi.fn(() =>
        of(wrap({ created: 1, skipped: [], zones: [{ zone: 'Lugano Nord', visits: 1 }] })),
      ),
      listInstallations: vi.fn(() =>
        of(wrap([installation('i-1'), installation('i-2', { last_log: null })], pageMeta)),
      ),
      getInstallation: vi.fn(() => of(wrap(installation('i-1')))),
      saveInstallation: vi.fn(() => of(wrap(installation('i-9')))),
      deleteInstallation: vi.fn(() => of(wrap(null))),
      listAssets: vi.fn(() => of(wrap([asset('a-1')]))),
      listLogs: vi.fn(() => of(wrap([chemistryLog('l-1')], pageMeta))),
      listContracts: vi.fn(() => of(wrap([contract('c-1'), contract('c-2', { status: 'DRAFT' })]))),
      listDosingRules: vi.fn(() => of(wrap([rule('r-1'), rule('r-2', { is_global: true })]))),
      saveDosingRule: vi.fn(() => of(wrap(rule('r-3')))),
      evaluate: vi.fn(() => of(wrap(evaluation()))),
      saveLog: vi.fn(() => of(wrap(chemistryLog('l-2')))),
      ingest: vi.fn(() => of(wrap(chemistryLog('l-3', { readings: { ph: 7.2 } })))),
      listVisits: vi.fn(() =>
        of(wrap([visit('v-1'), visit('v-2', { status: 'COMPLETED' })], pageMeta)),
      ),
      updateVisit: vi.fn(() => of(wrap(visit('v-1', { status: 'CANCELLED' })))),
      completeVisit: vi.fn(() =>
        of(
          wrap({
            visit: visit('v-1', { status: 'COMPLETED' }),
            billable_lines: [
              {
                description: 'Chlorine',
                quantity: 1,
                unit: 'KG',
                unit_price: 10,
                total_net: 10,
                vat_rate: 8.1,
                invoice_channel: 'QR_BILL',
              },
            ],
            stock_movements: 1,
          }),
        ),
      ),
      getVisitReport: vi.fn(() => of(wrap(visitReport()))),
      getVisitReportPrint: vi.fn(() => of(new Blob(['<html></html>']))),
      getPendingBillingLines: vi.fn(() => of(wrap(billingGroups()))),
      getRegister: vi.fn(() => of(wrap(registerData(), pageMeta))),
      addRegisterEntry: vi.fn(() => of(wrap({}))),
      exportRegister: vi.fn(() => of(new Blob(['a;b']))),
    };
    const params = convertToParamMap({ id: 'i-1' });
    TestBed.configureTestingModule({
      providers: [
        // Any navigation resolves (e.g. back to the list after a delete).
        provideRouter([{ path: '**', children: [] }]),
        PoolWellnessCalculatorStore,
        PoolWellnessContractsStore,
        PoolWellnessDashboardStore,
        PoolWellnessInstallationsStore,
        PoolWellnessRegisterStore,
        PoolWellnessVisitsStore,
        { provide: PoolWellnessApiService, useValue: api },
        {
          provide: AdminApiService,
          useValue: {
            listUsers: vi.fn(() =>
              of({ data: [{ id: 'u-1', name: 'Luca', email: 'l@x', is_active: true }] }),
            ),
          },
        },
        {
          provide: InventoryApiService,
          useValue: { getWarehouses: vi.fn(() => of({ data: [{ id: 'w-1', name: 'Van 1' }] })) },
        },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: ProductCatalogApiService,
          useValue: { listProducts: vi.fn(() => of({ data: [], meta: pageMeta })) },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(params),
            snapshot: {
              paramMap: params,
              queryParamMap: convertToParamMap({ installation: 'i-1' }),
            },
          },
        },
        { provide: TranslateService, useValue: translateSpy() },
        provideNzIcons(icons),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function render<T>(component: new () => T) {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return fixture;
  }

  const root = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;

  describe('dashboard', () => {
    it('shows the contract, opening, winterization and non-compliant counters with the alert', async () => {
      const element = root(await render(PoolWellnessDashboardComponent));

      expect(element.querySelector('[data-test="kpi-contracts"]')?.textContent).toContain('12');
      expect(element.querySelector('[data-test="kpi-openings"]')?.textContent).toContain('4');
      expect(element.querySelector('[data-test="kpi-winterizations"]')?.textContent).toContain('3');
      expect(element.querySelector('[data-test="kpi-non-compliant"]')?.textContent).toContain('1');
      expect(element.querySelector('[data-test="non-compliant-banner"]')).not.toBeNull();
      expect(element.querySelectorAll('[data-test="non-compliant-row"]')).toHaveLength(1);
      // The status is written out, not only coloured.
      expect(element.textContent).toContain('POOL.V.NON_COMPLIANT_CRITICAL');
    });

    it('groups the visits of the week by zone and moves between weeks', async () => {
      const fixture = await render(PoolWellnessDashboardComponent);
      const element = root(fixture);

      expect(element.querySelectorAll('[data-test="zone-column"]')).toHaveLength(1);
      expect(element.querySelectorAll('[data-test="route-visit"]')).toHaveLength(2);
      expect(element.querySelector('[data-test="route-progress"]')?.textContent).toContain(
        'POOL.UI.dashboard.routeProgress',
      );

      (element.querySelector('[data-test="week-next"]') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(api['getWeeklyRoute']).toHaveBeenLastCalledWith(expectedNextWeek());
    });

    it('shows no banner when every installation is compliant', async () => {
      api['getDashboard'].mockReturnValue(
        of(wrap(dashboard({ non_compliant_count: 0, non_compliant_installations: [] }))),
      );

      const element = root(await render(PoolWellnessDashboardComponent));

      expect(element.querySelector('[data-test="non-compliant-banner"]')).toBeNull();
    });
  });

  describe('campaign planner', () => {
    async function openDrawer() {
      const fixture = TestBed.createComponent(PoolCampaignDrawerComponent);
      fixture.componentRef.setInput('open', true);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    }

    interface DrawerApi {
      preview(): Promise<void>;
      confirm(): Promise<void>;
      patch(change: Record<string, unknown>): void;
      canConfirm(): boolean;
    }

    it('previews before creating anything and only confirms what was previewed', async () => {
      const fixture = await openDrawer();
      const component = fixture.componentInstance as unknown as DrawerApi;

      expect(component.canConfirm()).toBe(false);
      await component.preview();
      fixture.detectChanges();

      expect(api['previewCampaign']).toHaveBeenCalledTimes(1);
      expect(api['createCampaign']).not.toHaveBeenCalled();
      expect(document.body.querySelectorAll('[data-test="preview-row"]')).toHaveLength(1);
      expect(document.body.querySelector('[data-test="skipped-list"]')?.textContent).toContain(
        'POOL.SKIP.NO_ACTIVE_CONTRACT',
      );
      expect(component.canConfirm()).toBe(true);

      // Changing a filter after the preview invalidates it.
      component.patch({ zones: ['Other'] });
      expect(component.canConfirm()).toBe(false);

      await component.preview();
      await component.confirm();
      expect(api['createCampaign']).toHaveBeenCalledTimes(1);
    });

    it('sends the filters of the form and leaves out the empty ones', () => {
      const draft = {
        ...blankCampaign(new Date(2028, 2, 1)),
        zones: ['Lugano Nord'],
        technician_ids: ['u-1'],
        contract_tiers: ['PREMIUM' as const],
        crew_label: ' Crew A ',
        assign_technician_id: 'u-1',
      };

      expect(campaignPayload(draft)).toEqual({
        campaign_type: 'OPENING',
        from: '2028-03-01',
        to: '2028-03-15',
        zones: ['Lugano Nord'],
        technician_ids: ['u-1'],
        crew_label: 'Crew A',
        contract_tiers: ['PREMIUM'],
        assign_technician_id: 'u-1',
      });
      expect(campaignPayload(blankCampaign(new Date(2028, 2, 1)))).toEqual({
        campaign_type: 'OPENING',
        from: '2028-03-01',
        to: '2028-03-15',
      });
    });
  });

  describe('Langelier gauge', () => {
    async function gauge(lsi: PwEvaluation['lsi'] | null) {
      const fixture = TestBed.createComponent(PoolLsiGaugeComponent);
      fixture.componentRef.setInput('lsi', lsi);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return root(fixture);
    }

    it('turns the needle and writes the state out', async () => {
      const element = await gauge({
        value: 1,
        ph_saturation: 7.3,
        state: 'SCALE_FORMING',
        factors: null,
      });

      const needle = element.querySelector('[data-test="lsi-needle"]') as SVGElement;
      expect(needle.style.transform).toBe('rotate(45deg)');
      expect(element.querySelector('[data-test="lsi-state"]')?.textContent).toContain(
        'POOL.V.SCALE_FORMING',
      );
      expect(element.querySelector('svg')?.getAttribute('role')).toBe('img');
      expect(element.querySelector('svg')?.getAttribute('aria-label')).toContain(
        'POOL.UI.lsi.ariaLabel',
      );
    });

    it('explains why the index is missing', async () => {
      const element = await gauge({ value: null, ph_saturation: null, state: null, factors: null });

      expect(element.querySelector('svg')).toBeNull();
      expect(element.querySelector('[data-test="lsi-unavailable"]')).not.toBeNull();
    });
  });

  describe('installations', () => {
    it('lists the installations with the last water test of each', async () => {
      const element = root(await render(PoolWellnessInstallationsComponent));

      expect(element.querySelectorAll('[data-test="installation-row"]')).toHaveLength(2);
      expect(element.textContent).toContain('Villa Rossi i-1');
      expect(element.textContent).toContain('POOL.V.WARNING');
      expect(element.textContent).toContain('POOL.UI.empty.noLog');
    });

    it('searches with the filters of the screen', async () => {
      const fixture = await render(PoolWellnessInstallationsComponent);
      const component = fixture.componentInstance as unknown as {
        query: { set(value: string): void };
        active: { set(value: string): void };
        search(): Promise<void>;
      };

      component.query.set('lugano');
      component.active.set('active');
      await component.search();

      expect(api['listInstallations']).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'lugano', is_active: 1, page: 1 }),
      );
    });

    it('maps the state filter to the query value', () => {
      expect(activeFilterValue('all')).toBe('');
      expect(activeFilterValue('active')).toBe(1);
      expect(activeFilterValue('inactive')).toBe(0);
    });

    it('opens the file of an installation with its assets, history and contracts', async () => {
      const element = root(await render(PoolWellnessInstallationDetailComponent));

      expect(api['getInstallation']).toHaveBeenCalledWith('i-1');
      expect(api['listAssets']).toHaveBeenCalledWith('i-1');
      expect(api['listContracts']).toHaveBeenCalledWith({ installation_id: 'i-1' });
      expect(element.querySelector('[data-test="overview"]')?.textContent).toContain('Mario Rossi');
    });

    it('asks for a confirmation before an installation is deleted', async () => {
      const fixture = await render(PoolWellnessInstallationDetailComponent);
      const component = fixture.componentInstance as unknown as {
        deleteOpen: { set(value: boolean): void };
        confirmDelete(id: string): Promise<void>;
      };

      component.deleteOpen.set(true);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.body.textContent).toContain('POOL.UI.installation.deleteTitle');
      expect(api['deleteInstallation']).not.toHaveBeenCalled();

      await component.confirmDelete('i-1');
      expect(api['deleteInstallation']).toHaveBeenCalledWith('i-1');
    });
  });

  describe('calculator', () => {
    interface CalculatorApi {
      pickInstallation(id: string | null): void;
      setReading(key: string, value: number | null): void;
      volume: { set(value: number | null): void };
      logReading(): Promise<void>;
      importPayload(): Promise<void>;
      payloadText: { set(value: string): void };
      readings(): Record<string, number | null>;
    }

    it('loads the volume and the standard of the picked installation', async () => {
      const fixture = await render(PoolWellnessCalculatorComponent);
      const component = fixture.componentInstance as unknown as CalculatorApi & {
        volume(): number | null;
        standard(): string | null;
        installationId(): string | null;
      };

      // The installation of the query string is preselected.
      expect(component.installationId()).toBe('i-1');
      expect(component.volume()).toBe(50);
      expect(component.standard()).toBe('SIA_385_9');
    });

    it('evaluates live after a debounce and shows the gauge, the actions and the dosing', async () => {
      const fixture = await render(PoolWellnessCalculatorComponent);
      const component = fixture.componentInstance as unknown as CalculatorApi;
      vi.useFakeTimers();

      component.setReading('ph', 7.9);
      fixture.detectChanges();
      component.setReading('ph', 7.8);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(EVALUATE_DEBOUNCE_MS - 50);
      expect(api['evaluate']).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(100);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(api['evaluate']).toHaveBeenCalledTimes(1);
      expect(api['evaluate']).toHaveBeenCalledWith(
        expect.objectContaining({ installation_id: 'i-1', readings: { ph: 7.8 } }),
      );
      const element = root(fixture);
      expect(element.querySelector('[data-test="lsi-gauge"]')).not.toBeNull();
      expect(element.querySelector('[data-test="overall-compliance"]')?.textContent).toContain(
        'POOL.V.NON_COMPLIANT_CRITICAL',
      );
      expect(element.querySelector('[data-test="corrective-action"]')?.textContent).toContain(
        'POOL.ACTION.ADJUST_PH_DOWN',
      );
      expect(element.querySelector('[data-test="dose-item"]')?.textContent).toContain('0.35 kg');
      expect(element.querySelector('[data-test="dose-item"]')?.textContent).toContain(
        'POOL.DOSE.PH_DOWN',
      );
      expect(
        element.querySelector('[data-test="computed-combined_chlorine_mg_l"]')?.textContent,
      ).toContain('0.50');
    });

    it('does not evaluate without a pH', async () => {
      const fixture = await render(PoolWellnessCalculatorComponent);
      const component = fixture.componentInstance as unknown as CalculatorApi;
      vi.useFakeTimers();

      component.setReading('free_chlorine_mg_l', 1);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(EVALUATE_DEBOUNCE_MS * 2);

      expect(api['evaluate']).not.toHaveBeenCalled();
      expect(root(fixture).querySelector('[data-test="calculator-empty"]')).not.toBeNull();
    });

    it('logs the reading with one click, never sending the combined chlorine', async () => {
      const fixture = await render(PoolWellnessCalculatorComponent);
      const component = fixture.componentInstance as unknown as CalculatorApi;

      component.setReading('ph', 7.4);
      component.setReading('free_chlorine_mg_l', 1);
      await component.logReading();

      expect(api['saveLog']).toHaveBeenCalledWith({
        installation_id: 'i-1',
        standard_profile: 'SIA_385_9',
        disinfection_system: 'SALT_ELECTROLYSIS',
        readings: { ph: 7.4, free_chlorine_mg_l: 1 },
        source: 'MANUAL',
      });
    });

    it('imports the JSON of a photometer and fills the readings with what the API logged', async () => {
      const fixture = await render(PoolWellnessCalculatorComponent);
      const component = fixture.componentInstance as unknown as CalculatorApi;

      component.payloadText.set('{broken');
      await component.importPayload();
      expect(api['ingest']).not.toHaveBeenCalled();

      component.payloadText.set('{"ph": 7.2}');
      await component.importPayload();

      expect(api['ingest']).toHaveBeenCalledWith({
        installation_id: 'i-1',
        device: 'POOLLAB',
        payload: { ph: 7.2 },
      });
      expect(component.readings()).toEqual({ ph: 7.2 });
    });

    it('builds the evaluation request from a picked installation or a custom volume', () => {
      const readings = { ph: 7.4, free_chlorine_mg_l: null };

      expect(
        evaluatePayloadOf({
          installationId: 'i-1',
          volume: 50,
          standard: 'SIA_385_9',
          disinfection: null,
          readings,
        }),
      ).toEqual({ installation_id: 'i-1', standard_profile: 'SIA_385_9', readings: { ph: 7.4 } });
      expect(
        evaluatePayloadOf({
          installationId: null,
          volume: 40,
          standard: null,
          disinfection: 'OZONE',
          readings,
        }),
      ).toEqual({ volume_cubic_meters: 40, disinfection_system: 'OZONE', readings: { ph: 7.4 } });
      expect(
        evaluatePayloadOf({
          installationId: null,
          volume: null,
          standard: null,
          disinfection: null,
          readings,
        }),
      ).toBeNull();
    });

    it('only logs for an installation and sends the device of a measured source', () => {
      const input = {
        installationId: null,
        volume: 40,
        standard: null,
        disinfection: null,
        readings: { ph: 7.4 },
      };

      expect(logPayloadOf(input, 'MANUAL', '', '')).toBeNull();
      expect(
        logPayloadOf({ ...input, installationId: 'i-1' }, 'PHOTOMETER', ' PL-1 ', ' ok '),
      ).toEqual({
        installation_id: 'i-1',
        readings: { ph: 7.4 },
        source: 'PHOTOMETER',
        device_id: 'PL-1',
        notes: 'ok',
      });
      expect(
        logPayloadOf({ ...input, installationId: 'i-1' }, 'MANUAL', 'PL-1', ''),
      ).not.toHaveProperty('device_id');
    });

    it('takes the readings of a log back as inputs', () => {
      expect(
        inputsOfReadings({ ph: 7.2, combined_chlorine_mg_l: 0.3, free_chlorine_mg_l: null }),
      ).toEqual({ ph: 7.2 });
    });
  });

  describe('contracts and dosing rules', () => {
    it('lists the contracts with their visit progress and the dosing rules', async () => {
      const element = root(await render(PoolWellnessContractsComponent));

      expect(element.querySelectorAll('[data-test="contract-row"]')).toHaveLength(2);
      expect(element.textContent).toContain('CT-c-1');
      expect(element.textContent).toContain('POOL.V.ACTIVE');
      expect(element.textContent).toContain('5 / 20');
    });

    it('overrides a global rule by saving a new tenant rule', async () => {
      const fixture = await render(PoolWellnessContractsComponent);
      const component = fixture.componentInstance as unknown as {
        openRule(rule: PwDosingRule | null): void;
        saveRule(payload: NonNullable<ReturnType<typeof rulePayloadOf>>): Promise<void>;
      };
      const global = rule('r-2', { is_global: true });
      const payload = rulePayloadOf(draftOfRule(global));

      component.openRule(global);
      await component.saveRule(payload as NonNullable<typeof payload>);

      expect(api['saveDosingRule']).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'RULE-r-2' }),
        null,
      );
    });

    it('edits a tenant rule in place', async () => {
      const fixture = await render(PoolWellnessContractsComponent);
      const component = fixture.componentInstance as unknown as {
        openRule(rule: PwDosingRule | null): void;
        saveRule(payload: NonNullable<ReturnType<typeof rulePayloadOf>>): Promise<void>;
      };
      const own = rule('r-1');

      component.openRule(own);
      await component.saveRule(
        rulePayloadOf(draftOfRule(own)) as NonNullable<ReturnType<typeof rulePayloadOf>>,
      );

      expect(api['saveDosingRule']).toHaveBeenCalledWith(expect.anything(), 'r-1');
    });

    it('computes the progress and the filters of the list', () => {
      expect(visitProgress({ visits_planned: 20, visits_completed: 5 })).toBe(25);
      expect(visitProgress({ visits_planned: 0, visits_completed: 0 })).toBe(0);
      expect(visitProgress({ visits_planned: 2, visits_completed: 5 })).toBe(100);
      expect(contractFilters('ACTIVE', null, null, 2028)).toEqual({
        status: 'ACTIVE',
        installation_id: '',
        contract_tier: '',
        season_year: 2028,
      });
    });
  });

  describe('visits', () => {
    it('lists the visits with the action that fits their status', async () => {
      const element = root(await render(PoolWellnessVisitsComponent));

      expect(element.querySelectorAll('[data-test="visit-row"]')).toHaveLength(2);
      expect(element.querySelectorAll('[data-test="execute-visit"]')).toHaveLength(1);
      expect(element.querySelectorAll('[data-test="view-report"]')).toHaveLength(1);
      expect(api['getPendingBillingLines']).toHaveBeenCalled();
    });

    it('cancels a visit through the API', async () => {
      const fixture = await render(PoolWellnessVisitsComponent);
      const component = fixture.componentInstance as unknown as {
        cancelVisit(visit: PwVisit): Promise<void>;
      };

      await component.cancelVisit(visit('v-1'));

      expect(api['updateVisit']).toHaveBeenCalledWith('v-1', { status: 'CANCELLED' });
    });

    it('reschedules a visit with the new date and assignment', async () => {
      const fixture = await render(PoolWellnessVisitsComponent);
      const component = fixture.componentInstance as unknown as {
        openReschedule(visit: PwVisit): void;
        patchReschedule(change: Record<string, unknown>): void;
        saveReschedule(): Promise<void>;
      };

      component.openReschedule(visit('v-1'));
      component.patchReschedule({ scheduled_date: '2028-06-08', technician_id: 'u-1' });
      await component.saveReschedule();

      expect(api['updateVisit']).toHaveBeenCalledWith('v-1', {
        scheduled_date: '2028-06-08',
        technician_id: 'u-1',
        crew_label: null,
      });
    });

    it('loads the report of a completed visit and prints it through the authenticated client', async () => {
      const createObjectURL = vi.fn(() => 'blob:report');
      const revokeObjectURL = vi.fn();
      Object.assign(URL, { createObjectURL, revokeObjectURL });
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      const fixture = await render(PoolWellnessVisitsComponent);
      const component = fixture.componentInstance as unknown as {
        openReport(visit: PwVisit): void;
      };

      component.openReport(visit('v-2', { status: 'COMPLETED' }));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(api['getVisitReport']).toHaveBeenCalledWith('v-2');
      expect(document.body.querySelector('[data-test="report-sheet"]')?.textContent).toContain(
        'Villa Rossi',
      );
      expect(document.body.querySelectorAll('[data-test="report-task"]')).toHaveLength(2);

      (document.body.querySelector('[data-test="print-report"]') as HTMLButtonElement).click();
      await fixture.whenStable();

      expect(api['getVisitReportPrint']).toHaveBeenCalledWith('v-2');
      expect(open).toHaveBeenCalledWith('blob:report', '_blank', 'noopener');
      open.mockRestore();
    });

    it('builds the filters and the reschedule request', () => {
      expect(
        visitFilters({
          status: 'PLANNED',
          type: null,
          installationId: null,
          from: '2028-06-01',
          to: '',
          zone: ' Nord ',
        }),
      ).toEqual({
        status: 'PLANNED',
        visit_type: '',
        installation_id: '',
        from: '2028-06-01',
        to: '',
        zone: 'Nord',
        page: 1,
      });
      expect(
        reschedulePayload({ scheduled_date: '2028-06-08', technician_id: null, crew_label: ' ' }),
      ).toEqual({ scheduled_date: '2028-06-08', technician_id: null, crew_label: null });
    });
  });

  describe('visit execution', () => {
    it('starts from the checklist of the visit type, keeping what the visit stored', () => {
      const draft = executionDraftOf(
        visit('v-1', {
          checklist: [{ code: 'WATER_TESTING', done: true, note: 'ok' }],
          chemistry_log: chemistryLog('l-1'),
        }),
        ['BOTTOM_VACUUMING', 'WATER_TESTING'],
        new Date(2028, 5, 5, 9, 30),
      );

      expect(draft.checklist).toEqual([
        { code: 'BOTTOM_VACUUMING', done: false, note: '' },
        { code: 'WATER_TESTING', done: true, note: 'ok' },
      ]);
      expect(draft.readings).toEqual({ ph: 7.4, free_chlorine_mg_l: 1 });
      expect(draft.completed_at).toBe('2028-06-05T09:30');
    });

    it('needs the van warehouse for a consumable taken from the van stock', () => {
      const draft = {
        ...executionDraftOf(null, []),
        consumables: [
          { ...blankConsumable(), description: 'pH minus', quantity: 200, from_van_stock: true },
        ],
      };

      expect(needsVanWarehouse(draft)).toBe(true);
      expect(completionPayloadOf(draft)).toBeNull();

      const payload = completionPayloadOf({ ...draft, van_warehouse_id: 'w-1' });
      expect(payload?.van_warehouse_id).toBe('w-1');
      expect(payload?.consumables).toEqual([
        { description: 'pH minus', quantity: 200, unit: 'G', from_van_stock: true },
      ]);
    });

    it('refuses an incomplete consumable and drops the van warehouse when nothing comes from the van', () => {
      const incomplete = {
        ...executionDraftOf(null, []),
        consumables: [{ ...blankConsumable(), description: 'x', quantity: null }],
      };

      expect(consumablesAreValid(incomplete.consumables)).toBe(false);
      expect(completionPayloadOf(incomplete)).toBeNull();

      const payload = completionPayloadOf({
        ...executionDraftOf(null, ['WATER_TESTING']),
        van_warehouse_id: 'w-1',
        technician_notes: ' done ',
        water_makeup_m3: 2,
        backwash_performed: true,
        photos: [{ kind: 'BEFORE', data_url: 'data:image/png;base64,AAAA', name: 'a.png' }],
        readings: { ph: 7.4 },
      });
      expect(payload).toMatchObject({
        technician_notes: 'done',
        water_makeup_m3: 2,
        backwash_performed: true,
        readings: { ph: 7.4 },
        photos: [{ kind: 'BEFORE', data_url: 'data:image/png;base64,AAAA' }],
        checklist: [{ code: 'WATER_TESTING', done: false }],
      });
      expect(payload).not.toHaveProperty('van_warehouse_id');
    });
  });

  describe('register', () => {
    it('highlights the entries out of spec with text and not only colour', async () => {
      const element = root(await render(PoolWellnessRegisterComponent));

      const rows = element.querySelectorAll('[data-test="register-row"]');
      expect(rows).toHaveLength(2);
      expect(rows[0].classList.contains('out-of-spec')).toBe(true);
      expect(rows[1].classList.contains('out-of-spec')).toBe(false);
      expect(element.querySelectorAll('[data-test="out-of-spec-flag"]')).toHaveLength(1);
      expect(element.querySelector('[data-test="out-of-spec-flag"]')?.textContent).toContain(
        'POOL.UI.register.outOfSpec',
      );
      expect(element.querySelector('[data-test="register-summary"]')?.textContent).toContain('3.5');
    });

    it('filters on the out of spec entries only', async () => {
      const fixture = await render(PoolWellnessRegisterComponent);
      const component = fixture.componentInstance as unknown as {
        outOfSpecOnly: { set(value: boolean): void };
        search(): Promise<void>;
      };

      component.outOfSpecOnly.set(true);
      await component.search();

      expect(api['getRegister']).toHaveBeenLastCalledWith(
        expect.objectContaining({ out_of_spec_only: 1, page: 1 }),
      );
    });

    it('exports the CSV with the filters of the screen and downloads it', async () => {
      const createObjectURL = vi.fn(() => 'blob:csv');
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      const fixture = await render(PoolWellnessRegisterComponent);
      const component = fixture.componentInstance as unknown as { exportCsv(): Promise<void> };

      await component.exportCsv();

      expect(api['exportRegister']).toHaveBeenCalledWith(
        expect.not.objectContaining({ page: expect.anything() }),
      );
      expect(createObjectURL).toHaveBeenCalled();
      expect(click).toHaveBeenCalled();
      click.mockRestore();
    });

    it('adds a make-up water entry only with a volume', async () => {
      const fixture = await render(PoolWellnessRegisterComponent);
      const component = fixture.componentInstance as unknown as {
        openEntry(): void;
        patchEntry(change: Record<string, unknown>): void;
        saveEntry(): Promise<void>;
      };

      component.openEntry();
      component.patchEntry({ installation_id: 'i-1', entry_type: 'WATER_MAKEUP' });
      await component.saveEntry();
      expect(api['addRegisterEntry']).not.toHaveBeenCalled();

      component.patchEntry({ quantity_m3: 3 });
      await component.saveEntry();

      expect(api['addRegisterEntry']).toHaveBeenCalledWith(
        expect.objectContaining({
          installation_id: 'i-1',
          entry_type: 'WATER_MAKEUP',
          quantity_m3: 3,
        }),
      );
    });

    it('never offers the water test as a manual entry', () => {
      expect(MANUAL_ENTRY_TYPES).not.toContain('WATER_TEST');
      expect(MANUAL_ENTRY_TYPES).toContain('FILTER_BACKWASH');
      expect(entryNeedsQuantity('WATER_MAKEUP')).toBe(true);
      expect(entryNeedsQuantity('INSPECTION')).toBe(false);
    });

    it('builds the entry request and the filters', () => {
      const draft = {
        ...blankEntry(new Date(2028, 5, 1, 8, 0)),
        installation_id: 'i-1',
        entry_type: 'CORRECTIVE_ACTION' as const,
        corrective_action_code: 'ADJUST_PH_DOWN',
        quantity_m3: 5,
        notes: ' fixed ',
      };

      expect(entryPayloadOf(draft)).toEqual({
        installation_id: 'i-1',
        entry_type: 'CORRECTIVE_ACTION',
        recorded_at: new Date('2028-06-01T08:00').toISOString(),
        notes: 'fixed',
        corrective_action_code: 'ADJUST_PH_DOWN',
      });
      expect(entryPayloadOf(blankEntry())).toBeNull();

      const state = {
        installationId: null,
        from: '2028-06-01',
        to: '',
        standard: null,
        status: 'WARNING' as const,
        entryType: null,
        outOfSpecOnly: true,
      };
      expect(registerFilters(state, 2)).toMatchObject({
        compliance_status: 'WARNING',
        out_of_spec_only: 1,
        page: 2,
      });
      expect(registerExportFilters(state)).not.toHaveProperty('page');
    });
  });

  describe('forms', () => {
    it('requires name, type, positive volume and standard before an installation is saved', () => {
      const blank = blankInstallation();

      expect(installationErrors(blank)).toEqual([
        'name',
        'installation_type',
        'volume_cubic_meters',
      ]);
      expect(installationPayloadOf(blank)).toBeNull();

      const draft = {
        ...blank,
        name: ' Villa ',
        installation_type: 'RESIDENTIAL_POOL' as const,
        volume_cubic_meters: 45,
        zone: ' ',
      };
      expect(installationPayloadOf(draft)).toMatchObject({
        name: 'Villa',
        volume_cubic_meters: 45,
        zone: null,
        standard_profile: 'NONE_PRIVATE',
        country: 'IT',
        dosing_controller_metadata: null,
      });
    });

    it('keeps only the filled probe fields of the dosing controller', () => {
      const draft = {
        ...blankInstallation(),
        has_dosing_control_unit: true,
        controller_model: 'Controller X',
        redox_probe: ' ',
        telemetry_endpoint: 'https://example.test/t',
      };

      expect(controllerMetadataOf(draft)).toEqual({
        controller_model: 'Controller X',
        telemetry_endpoint: 'https://example.test/t',
      });
      expect(controllerMetadataOf({ ...draft, has_dosing_control_unit: false })).toBeNull();
      expect(
        controllerMetadataOf({ ...blankInstallation(), has_dosing_control_unit: true }),
      ).toBeNull();
    });

    it('round-trips an installation through the form', () => {
      const original = installation('i-1', {
        has_dosing_control_unit: true,
        dosing_controller_metadata: { controller_model: 'C', ph_probe: 'P' },
        spa_features: ['SAUNA'],
      });

      const payload = installationPayloadOf(draftOfInstallation(original));

      expect(payload).toMatchObject({
        name: original.name,
        spa_features: ['SAUNA'],
        dosing_controller_metadata: { controller_model: 'C', ph_probe: 'P' },
        standard_profile: 'SIA_385_9',
      });
      expect(payload).not.toHaveProperty('turnover_hours');
      expect(payload).not.toHaveProperty('id');
    });

    it('requires an asset type and a name', () => {
      expect(assetPayloadOf(blankAsset())).toBeNull();
      expect(assetPayloadOf({ ...blankAsset(), asset_type: 'PUMP', name: ' ' })).toBeNull();
      expect(assetPayloadOf(draftOfAsset(asset('a-1')))).toMatchObject({
        asset_type: 'PUMP',
        name: 'Pump a-1',
        warranty_expires_on: '2099-04-01',
      });
      expect(assetPayloadOf(draftOfAsset(asset('a-1')))).not.toHaveProperty('warranty_active');
    });

    it('starts a contract with the currency and VAT rate of the country and validates the period', () => {
      expect(COUNTRY_CONTRACT_DEFAULTS.CH.currency).toBe('CHF');
      expect(COUNTRY_CONTRACT_DEFAULTS.IT.currency).toBe('EUR');

      const blank = blankContract(new Date(2028, 2, 1));
      expect(blank.starts_on).toBe('2028-01-01');
      expect(blank.ends_on).toBe('2028-12-31');
      expect(contractErrors(blank)).toEqual(['installation_id', 'price_net']);
      expect(
        contractErrors({ ...blank, installation_id: 'i-1', price_net: 10, ends_on: '2027-01-01' }),
      ).toEqual(['period']);

      const payload = contractPayloadOf({ ...blank, installation_id: 'i-1', price_net: 1500 });
      expect(payload).toMatchObject({ installation_id: 'i-1', price_net: 1500, season_year: 2028 });
      expect(payload).not.toHaveProperty('number');
    });

    it('round-trips a contract through the form', () => {
      const payload = contractPayloadOf(draftOfContract(contract('c-1')));

      expect(payload).toMatchObject({ contract_tier: 'STANDARD', currency: 'CHF', vat_rate: 8.1 });
      expect(payload).not.toHaveProperty('visits_planned');
    });

    it('fills a rule from its chemical and requires the amounts', () => {
      expect(rulePayloadOf(blankRule())).toBeNull();

      const chemical = dictionary().catalogs.chemicals[1];
      const filled = applyChemical(
        { ...blankRule(), code: 'R-1', amount_per_m3: 2, per_delta: 1 },
        chemical,
      );

      expect(filled).toMatchObject({
        chemical_code: 'SODIUM_HYPOCHLORITE_12',
        target: 'FREE_CHLORINE_UP',
        unit: 'ML',
        concentration_percent: 12,
      });
      expect(rulePayloadOf(filled)).toMatchObject({ code: 'R-1', unit: 'ML', product_name: null });
      expect(applyChemical(blankRule(), undefined)).toEqual(blankRule());
    });
  });
});

/** Monday after the week the dashboard store starts on (the current week). */
function expectedNextWeek(): string {
  const today = new Date();
  const offset = (today.getDay() + 6) % 7;
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset + 7, 12);
  const month = `${monday.getMonth() + 1}`.padStart(2, '0');
  const day = `${monday.getDate()}`.padStart(2, '0');
  return `${monday.getFullYear()}-${month}-${day}`;
}
