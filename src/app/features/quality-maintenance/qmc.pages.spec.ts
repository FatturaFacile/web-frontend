import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { FormControl, FormGroup } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QmcApiService, QualityApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { QmcAssetsComponent, flattenAssets } from './qmc-assets.component';
import { QmcEightDComponent } from './qmc-eight-d.component';
import { QmcInspectionPlansComponent } from './qmc-inspection-plans.component';
import {
  QmcInspectionsComponent,
  entriesOf,
  executionRows,
  resultInputs,
  suggestedStatus,
} from './qmc-inspections.component';
import { QmcInstrumentsComponent } from './qmc-instruments.component';
import { QmcNcrsComponent } from './qmc-ncrs.component';
import { QmcOverviewComponent } from './qmc-overview.component';
import { QmcPlansComponent, meterComplete, thresholdsOrdered } from './qmc-plans.component';
import { QmcWorkOrdersComponent } from './qmc-work-orders.component';
import {
  alert,
  asset,
  eightD,
  inspection,
  inspectionPlan,
  instrumentStatus,
  maintenancePlan,
  ncr,
  overview,
  pageOf,
  translateSpy,
  workOrder,
} from './qmc.testing';

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };

function configure(
  api: Record<string, unknown>,
  options: {
    query?: Record<string, string>;
    params?: Record<string, string>;
    extra?: { provide: unknown; useValue: unknown }[];
  } = {},
): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: QmcApiService, useValue: api },
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            paramMap: convertToParamMap(options.params ?? {}),
            queryParamMap: convertToParamMap(options.query ?? {}),
          },
        },
      },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy() },
      ...(options.extra ?? []),
      provideNzIcons(icons),
    ],
  });
}

/** Renders the page and lets the promises of the stores settle. */
async function render<T>(component: new () => T) {
  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  await fixture.whenStable();
  await new Promise<void>((resolve) => setTimeout(resolve));
  fixture.detectChanges();
  return fixture;
}

const html = (fixture: { nativeElement: unknown }) => fixture.nativeElement as HTMLElement;

const problem = (status: number, errors: Record<string, string[]>) =>
  throwError(() => new HttpErrorResponse({ status, error: { errors } }));

describe('overview', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the KPI cards, the alerts and the quick actions', async () => {
    const api = {
      getOverview: vi.fn(() =>
        of(
          overview({
            alerts: [
              alert(),
              alert({
                type: 'breakdown_open',
                severity: 'critical',
                reference_id: 'w-1',
                reference_label: 'WO-9',
              }),
            ],
          }),
        ),
      ),
    };
    configure(api);

    const element = html(await render(QmcOverviewComponent));

    expect(api.getOverview).toHaveBeenCalledWith(null, null);
    expect(element.querySelector('[data-test="kpi-fpy"]')?.textContent).toContain('92');
    expect(element.querySelector('[data-test="kpi-open-ncr"]')?.textContent).toContain('4');
    expect(element.querySelector('[data-test="kpi-overdue"]')?.textContent).toContain('3');
    expect(element.querySelector('[data-test="kpi-mtbf"]')?.textContent).toContain('120');
    expect(element.querySelector('[data-test="alerts"]')?.textContent).toContain('CAL-1');
    expect(element.querySelector('[data-test="alerts"]')?.textContent).toContain('WO-9');
    expect(element.querySelectorAll('[data-test="quick-actions"] a')).toHaveLength(5);
  });

  it('shows the empty state without alerts and the refusal when the read fails', async () => {
    configure({ getOverview: vi.fn(() => of(overview({ alerts: [] }))) });
    expect(
      html(await render(QmcOverviewComponent)).querySelector('[data-test="no-alerts"]'),
    ).not.toBeNull();

    TestBed.resetTestingModule();
    configure({
      getOverview: vi.fn(() =>
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Boom' } })),
      ),
    });
    const element = html(await render(QmcOverviewComponent));

    expect(element.querySelector('[data-test="load-error"]')).not.toBeNull();
    expect(element.querySelector('[data-test="no-alerts"]')).toBeNull();
  });
});

describe('inspection plans', () => {
  const api = {
    listInspectionPlans: vi.fn(),
    getInspectionPlan: vi.fn(),
    createInspectionPlan: vi.fn(),
    updateInspectionPlan: vi.fn(),
    activateInspectionPlan: vi.fn(),
    reviseInspectionPlan: vi.fn(),
    deleteInspectionPlan: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listInspectionPlans.mockReturnValue(
      of(
        pageOf([
          inspectionPlan(),
          inspectionPlan('p-2', {
            code: 'IP-2',
            status: 'active',
            standards: { iatf_16949: true, gmp: true },
          }),
        ]),
      ),
    );
    api.getInspectionPlan.mockReturnValue(of(inspectionPlan()));
    api.createInspectionPlan.mockReturnValue(of({ data: inspectionPlan(), message: 'Saved' }));
    api.activateInspectionPlan.mockReturnValue(
      of({ data: inspectionPlan('p-1', { status: 'active' }), message: 'Activated' }),
    );
    configure(api);
  });

  it('lists the plans with their standards badges', async () => {
    const element = html(await render(QmcInspectionPlansComponent));

    expect(element.textContent).toContain('IP-1');
    expect(element.textContent).toContain('ISO 9001');
    expect(element.textContent).toContain('IATF 16949');
    expect(element.textContent).toContain('GMP');
  });

  it('builds the payload of a plan with its characteristics and creates it', async () => {
    const fixture = await render(QmcInspectionPlansComponent);
    const component = fixture.componentInstance;

    component.openCreate();
    component.form.patchValue({
      code: 'IP-9',
      name: ' Final check ',
      scope: 'final',
      sampling_method: 'aql',
      aql_level: '1.0',
    });
    component.form.controls.items.at(0).patchValue({
      characteristic_code: 'DIA',
      name: 'Diameter',
      inspection_type: 'quantitative',
      unit: 'mm',
      nominal: 10,
      lsl: 9.5,
      usl: 10.5,
      warning_margin_pct: 10,
      severity: 'major',
    });

    expect(component.form.valid).toBe(true);
    const payload = component.buildPayload();
    expect(payload).toMatchObject({
      code: 'IP-9',
      name: 'Final check',
      scope: 'final',
      sampling_method: 'aql',
      aql_level: '1.0',
      sample_size: null,
      standards: { iso_9001: true, iatf_16949: false, gmp: false },
    });
    expect(payload.items?.[0]).toMatchObject({
      characteristic_code: 'DIA',
      lsl: 9.5,
      usl: 10.5,
      nominal: 10,
      sort_order: 0,
      max_defects: null,
    });

    await component.save();
    expect(api.createInspectionPlan).toHaveBeenCalledWith(payload);
  });

  it('ignores onPageChange for the current page and reloads on a new page', async () => {
    const component = (await render(QmcInspectionPlansComponent)).componentInstance;
    api.listInspectionPlans.mockClear();

    component.onPageChange(1);
    expect(api.listInspectionPlans).not.toHaveBeenCalled();

    component.onPageChange(2);
    expect(api.listInspectionPlans).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('rejects inverted limits and a sampling method without its parameter', async () => {
    const component = (await render(QmcInspectionPlansComponent)).componentInstance;
    component.openCreate();
    component.form.patchValue({ code: 'IP-9', name: 'Check' });
    const group = component.form.controls.items.at(0);
    group.patchValue({ characteristic_code: 'A', name: 'A', lsl: 11, usl: 10 });

    expect(group.hasError('limitsOrder')).toBe(true);

    group.patchValue({ lsl: 9 });
    component.form.patchValue({ sampling_method: 'fixed', sample_size: null });
    expect(component.form.hasError('sampleSize')).toBe(true);
    component.form.patchValue({ sample_size: 5 });
    expect(component.form.hasError('sampleSize')).toBe(false);
  });

  it('shows the refusal of the API when the save fails', async () => {
    api.createInspectionPlan.mockReturnValue(
      problem(422, { code: ['The code has already been taken.'] }),
    );
    const component = (await render(QmcInspectionPlansComponent)).componentInstance;
    component.openCreate();
    component.form.patchValue({ code: 'IP-1', name: 'Dup' });
    component.form.controls.items.at(0).patchValue({ characteristic_code: 'A', name: 'A' });

    await component.save();

    expect(component.formError()).toBe('The code has already been taken.');
    expect(messageSpy.error).toHaveBeenCalledWith('The code has already been taken.');
  });

  it('opens a draft for editing with its characteristics and an active plan read only', async () => {
    const component = (await render(QmcInspectionPlansComponent)).componentInstance;

    component.openPlan(inspectionPlan());
    expect(component.mode()).toBe('edit');
    expect(component.form.controls.items.length).toBe(1);

    api.getInspectionPlan.mockReturnValue(of(inspectionPlan('p-2', { status: 'active' })));
    component.openPlan(inspectionPlan('p-2', { status: 'active' }));
    expect(component.mode()).toBe('view');
  });

  it('activates a plan and shows the message of the API', async () => {
    const component = (await render(QmcInspectionPlansComponent)).componentInstance;

    component.activate(inspectionPlan());

    expect(api.activateInspectionPlan).toHaveBeenCalledWith('p-1');
    expect(messageSpy.success).toHaveBeenCalledWith('Activated');
  });
});

describe('inspection execution helpers', () => {
  const results = inspection().results ?? [];

  it('evaluates every row with the rule of the API and builds the saved results', () => {
    const entries = {
      ...entriesOf(results),
      DIA: { measured: 10.46, defects: null, qualitative: null },
      VIS: { measured: null, defects: null, qualitative: 'pass' as const },
      BUR: { measured: null, defects: 2, qualitative: null },
    };

    const rows = executionRows(results, entries);

    expect(rows.map((row) => row.verdict)).toEqual(['warning_near_limit', 'pass', 'fail']);
    expect(rows[0].bar?.marker).not.toBeNull();
    expect(rows[1].bar).toBeNull();
    expect(resultInputs(rows)).toEqual([
      { characteristic_code: 'DIA', measured_value: 10.46 },
      { characteristic_code: 'VIS', qualitative_result: 'pass' },
      { characteristic_code: 'BUR', defect_count: 2 },
    ]);
  });

  it('suggests the final status: pending until the mandatory ones are typed, rejected on a major failure, conditional on a near limit', () => {
    const rowsOf = (dia: number | null, vis: 'pass' | 'fail' | null, bur: number | null) =>
      executionRows(results, {
        DIA: { measured: dia, defects: null, qualitative: null },
        VIS: { measured: null, defects: null, qualitative: vis },
        BUR: { measured: null, defects: bur, qualitative: null },
      });

    expect(suggestedStatus(rowsOf(10, 'pass', null))).toBeNull();
    expect(suggestedStatus(rowsOf(10, 'pass', 0))).toBe('passed');
    expect(suggestedStatus(rowsOf(10.48, 'pass', 0))).toBe('conditionally_approved');
    expect(suggestedStatus(rowsOf(12, 'pass', 0))).toBe('rejected');
    // A failed minor characteristic only conditionally approves.
    expect(suggestedStatus(rowsOf(10, 'fail', 0))).toBe('conditionally_approved');
    expect(suggestedStatus([])).toBeNull();
  });
});

describe('inspections', () => {
  const api = {
    listInspections: vi.fn(),
    listInspectionPlans: vi.fn(),
    listInstrumentStatus: vi.fn(),
    getInspection: vi.fn(),
    startInspection: vi.fn(),
    recordInspectionResults: vi.fn(),
    completeInspection: vi.fn(),
    raiseNcrFromInspection: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listInspections.mockReturnValue(of(pageOf([inspection()])));
    api.listInspectionPlans.mockReturnValue(
      of(pageOf([inspectionPlan('p-1', { status: 'active' })])),
    );
    api.listInstrumentStatus.mockReturnValue(of(pageOf([instrumentStatus()])));
    api.getInspection.mockReturnValue(of(inspection()));
    api.startInspection.mockReturnValue(of({ data: inspection(), message: 'Started' }));
    api.recordInspectionResults.mockImplementation(
      (_id: string, payload: { results: { characteristic_code: string }[] }) =>
        of({
          data: inspection('ins-1', {
            results: inspection().results?.map((result) => ({ ...result, outcome: 'pass' })),
          }),
          message: `Saved ${payload.results.length}`,
        }),
    );
    api.completeInspection.mockReturnValue(
      of({
        data: inspection('ins-1', { status: 'rejected', results: inspection().results }),
        message: 'Completed',
      }),
    );
    api.raiseNcrFromInspection.mockReturnValue(of({ data: ncr(), message: 'NCR raised' }));
    configure(api);
  });

  it('lists the inspections and opens the start form from the quick action', async () => {
    TestBed.resetTestingModule();
    configure(api, { query: { new: '1' } });
    const fixture = await render(QmcInspectionsComponent);

    expect(html(fixture).textContent).toContain('INS-0001');
    expect(fixture.componentInstance.startOpen()).toBe(true);
    expect(api.listInspectionPlans).toHaveBeenCalledWith({ status: 'active', per_page: 100 });
  });

  it('starts an inspection from a plan and opens it', async () => {
    const component = (await render(QmcInspectionsComponent)).componentInstance;
    component.openStart();
    component.startForm.patchValue({ plan_id: 'p-1', lot_number: ' L7 ', quantity_inspected: 20 });

    await component.start();

    expect(api.startInspection).toHaveBeenCalledWith(
      expect.objectContaining({
        plan_id: 'p-1',
        lot_number: 'L7',
        quantity_inspected: 20,
        auto_ncr: true,
        inspector_id: null,
      }),
    );
    expect(component.startOpen()).toBe(false);
    expect(api.getInspection).toHaveBeenCalledWith('ins-1');
  });

  it('shows the live verdict while the operator types and sends the typed results', async () => {
    const component = (await render(QmcInspectionsComponent)).componentInstance;
    component.open(inspection());

    component.setMeasured('DIA', 10.46);
    expect(component.rows()[0].verdict).toBe('warning_near_limit');
    component.setMeasured('DIA', 10.9);
    expect(component.rows()[0].verdict).toBe('fail');
    component.setQualitative('VIS', 'pass');
    component.setDefects('BUR', 0);

    expect(component.suggested()).toBe('rejected');
    const typed = component.resultsPayload();
    expect(typed).toEqual({
      instrument_id: null,
      results: [
        { characteristic_code: 'DIA', measured_value: 10.9 },
        { characteristic_code: 'VIS', qualitative_result: 'pass' },
        { characteristic_code: 'BUR', defect_count: 0 },
      ],
    });

    expect(await component.saveResults()).toBe(true);
    expect(api.recordInspectionResults).toHaveBeenCalledWith('ins-1', typed);
  });

  it('completes the inspection after saving the results and locks it', async () => {
    const component = (await render(QmcInspectionsComponent)).componentInstance;
    component.open(inspection());
    component.setMeasured('DIA', 10);
    component.completeForm.patchValue({ disposition_notes: ' Rework ', quantity_rejected: 2 });

    await component.complete();

    expect(api.completeInspection).toHaveBeenCalledWith(
      'ins-1',
      expect.objectContaining({
        auto_ncr: true,
        override_status: null,
        disposition_notes: 'Rework',
        quantity_rejected: 2,
      }),
    );
    expect(component.current()?.status).toBe('rejected');
    expect(component.locked()).toBe(true);
  });

  it('creates the NCR of a failed inspection with one click', async () => {
    const component = (await render(QmcInspectionsComponent)).componentInstance;
    component.open(inspection());
    component.setMeasured('DIA', 12);
    expect(component.canRaiseNcr()).toBe(true);

    await component.raiseNcr();

    expect(api.raiseNcrFromInspection).toHaveBeenCalledWith('ins-1');
    expect(component.createdNcr()?.number).toBe('NCR-0001');
    expect(component.current()?.ncr_id).toBe('n-1');
    expect(component.canRaiseNcr()).toBe(false);
  });

  it('keeps the refusal of the API when the completion is refused', async () => {
    api.completeInspection.mockReturnValue(
      problem(422, { results: ['A mandatory characteristic has no result'] }),
    );
    const component = (await render(QmcInspectionsComponent)).componentInstance;
    component.open(inspection());
    component.setMeasured('DIA', 10);

    await component.complete();

    expect(component.drawerError()).toBe('A mandatory characteristic has no result');
    expect(component.locked()).toBe(false);
  });
});

describe('non-conformities', () => {
  const api = {
    listNcrs: vi.fn(),
    getNcr: vi.fn(),
    createNcr: vi.fn(),
    updateNcrDetails: vi.fn(),
    applyContainment: vi.fn(),
    escalateNcrToEightD: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listNcrs.mockReturnValue(
      of(pageOf([ncr(), ncr('n-2', { number: 'NCR-0002', is_overdue: true })])),
    );
    api.getNcr.mockReturnValue(of(ncr()));
    api.createNcr.mockReturnValue(of({ data: ncr(), message: 'Saved' }));
    api.updateNcrDetails.mockReturnValue(
      of({ data: ncr('n-1', { title: 'Updated' }), message: 'Saved' }),
    );
    api.applyContainment.mockReturnValue(
      of({ data: ncr('n-1', { extended_status: 'containment_applied' }), message: 'Contained' }),
    );
    api.escalateNcrToEightD.mockReturnValue(of({ data: eightD('d-9'), message: 'Opened' }));
    configure(api);
  });

  it('lists the NCRs with their overdue flag and filters by severity', async () => {
    const fixture = await render(QmcNcrsComponent);

    expect(html(fixture).textContent).toContain('NCR-0002');
    fixture.componentInstance.applyFilters({ severity: 'critical' });
    expect(api.listNcrs).toHaveBeenLastCalledWith(
      expect.objectContaining({ severity: 'critical', page: 1 }),
    );
  });

  it('creates an NCR without a status and edits one with its status', async () => {
    const component = (await render(QmcNcrsComponent)).componentInstance;
    component.openCreate();
    component.form.patchValue({ title: ' Burrs ', severity: 'critical', quantity_affected: 5 });

    expect(component.buildPayload()).toMatchObject({
      title: 'Burrs',
      severity: 'critical',
      quantity_affected: 5,
      owner_id: null,
    });
    expect(component.buildPayload().extended_status).toBeUndefined();
    await component.save();
    expect(api.createNcr).toHaveBeenCalled();

    component.openNcr('n-1');
    expect(component.mode()).toBe('edit');
    component.form.patchValue({ title: 'Updated', extended_status: 'under_investigation' });
    await component.save();
    expect(api.updateNcrDetails).toHaveBeenCalledWith(
      'n-1',
      expect.objectContaining({ title: 'Updated', extended_status: 'under_investigation' }),
    );
  });

  it('follows the workflow step of the extended status', async () => {
    const component = (await render(QmcNcrsComponent)).componentInstance;

    component.openNcr('n-1');
    expect(component.stepIndex()).toBe(1);
    expect(component.isOpen()).toBe(true);

    api.getNcr.mockReturnValue(
      of(ncr('n-1', { extended_status: 'closed', effective_status: 'closed' })),
    );
    component.openNcr('n-1');
    expect(component.stepIndex()).toBe(6);
    expect(component.isOpen()).toBe(false);
  });

  it('applies the containment with its disposition and quantities', async () => {
    const component = (await render(QmcNcrsComponent)).componentInstance;
    component.openNcr('n-1');
    component.containmentForm.patchValue({
      disposition: 'scrap',
      action: ' Sort the lot ',
      quantity_affected: 10,
      quantity_defective: 3,
      estimated_cost: 40,
    });

    await component.containment();

    expect(api.applyContainment).toHaveBeenCalledWith('n-1', {
      disposition: 'scrap',
      action: 'Sort the lot',
      quantity_affected: 10,
      quantity_defective: 3,
      estimated_cost: 40,
    });
    expect(component.current()?.extended_status).toBe('containment_applied');
  });

  it('escalates to an 8D and opens it', async () => {
    const component = (await render(QmcNcrsComponent)).componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    component.openNcr('n-1');
    component.escalateForm.patchValue({ title: 'Burrs 8D', kind: 'both' });

    await component.escalate();

    expect(api.escalateNcrToEightD).toHaveBeenCalledWith('n-1', {
      kind: 'both',
      leader_id: null,
      target_date: null,
      title: 'Burrs 8D',
    });
    expect(navigate).toHaveBeenCalledWith(['/qmc/eight-d', 'd-9']);
  });
});

describe('8D and CAPA workspace', () => {
  const api = {
    listEightD: vi.fn(),
    getEightD: vi.fn(),
    createEightD: vi.fn(),
    saveEightDDiscipline: vi.fn(),
    advanceEightD: vi.fn(),
    addEightDAction: vi.fn(),
    completeEightDAction: vi.fn(),
    updateEightDAction: vi.fn(),
    verifyEightDEffectiveness: vi.fn(),
    closeEightD: vi.fn(),
    cancelEightD: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listEightD.mockReturnValue(of(pageOf([eightD()])));
    api.getEightD.mockReturnValue(of(eightD()));
    api.saveEightDDiscipline.mockReturnValue(of({ data: eightD(), message: 'Saved' }));
    api.advanceEightD.mockReturnValue(
      of({ data: eightD('d-1', { current_discipline: 5 }), message: 'Advanced' }),
    );
    api.createEightD.mockReturnValue(of({ data: eightD('d-2'), message: 'Opened' }));
    api.verifyEightDEffectiveness.mockReturnValue(
      of({ data: eightD('d-1', { effectiveness_result: 'effective' }), message: 'Checked' }),
    );
    api.closeEightD.mockReturnValue(
      of({ data: eightD('d-1', { status: 'verified' }), message: 'Closed' }),
    );
    configure(api);
  });

  it('lists the reports and opens the workspace on the current discipline', async () => {
    const fixture = await render(QmcEightDComponent);
    expect(html(fixture).textContent).toContain('8D-0001');

    await fixture.componentInstance.openReport('d-1');
    fixture.detectChanges();

    expect(fixture.componentInstance.viewing()).toBe(4);
    expect(html(fixture).querySelector('[data-test="steps"]')).not.toBeNull();
    expect(html(fixture).querySelector('[data-test="d4-form"]')).not.toBeNull();
  });

  it('opens the report of the route', async () => {
    TestBed.resetTestingModule();
    configure(api, { params: { id: 'd-1' } });

    const fixture = await render(QmcEightDComponent);

    expect(api.getEightD).toHaveBeenCalledWith('d-1');
    expect(fixture.componentInstance.store.report()?.id).toBe('d-1');
  });

  it('saves D4 with the 5 whys, the Ishikawa chips and the escape point', async () => {
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    await component.openReport('d-1');
    fixture.detectChanges();

    component.rootCauseForm.controls.why_chain.at(0).setValue('Tool worn');
    component.rootCauseForm.controls.why_chain.at(1).setValue('No tool life counter');
    component.rootCauseForm.controls.escape_point.setValue(' Final check missed it ');
    component.setCauseDraft('machine', ' Spindle play ');
    component.addCause('machine');
    component.setCauseDraft('man', 'Training gap');
    component.addCause('man');
    component.addCause('method');

    expect(component.disciplinePayload(4)).toEqual({
      why_chain: ['Tool worn', 'No tool life counter'],
      ishikawa: {
        man: ['Training gap'],
        machine: ['Spindle play'],
        material: [],
        method: [],
        measurement: [],
        environment: [],
      },
      escape_point: 'Final check missed it',
    });

    await component.saveDiscipline(4);
    expect(api.saveEightDDiscipline).toHaveBeenCalledWith('d-1', 4, component.disciplinePayload(4));

    component.removeCause('machine', 0);
    expect(component.ishikawa().machine).toEqual([]);
  });

  it('builds the payload of every other discipline', async () => {
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    await component.openReport('d-1');
    fixture.detectChanges();

    component.teamForm.controls.leader_id.setValue('11111111-1111-4111-8111-111111111111');
    component.addMember();
    component.teamForm.controls.members
      .at(0)
      .patchValue({ user_id: '22222222-2222-4222-8222-222222222222', role: ' QA ' });
    expect(component.disciplinePayload(1)).toEqual({
      leader_id: '11111111-1111-4111-8111-111111111111',
      members: [{ user_id: '22222222-2222-4222-8222-222222222222', role: 'QA' }],
    });

    component.problemForm.patchValue({ what: 'Leak', how_many: '12 pcs' });
    expect(component.disciplinePayload(2)).toMatchObject({
      what: 'Leak',
      how_many: '12 pcs',
      who: null,
    });

    component.addContainmentAction();
    component.containmentForm.controls.actions
      .at(0)
      .patchValue({ description: 'Sort stock', done: true });
    expect(component.disciplinePayload(3)).toMatchObject({
      actions: [{ description: 'Sort stock', responsible_id: null, due_date: null, done: true }],
    });

    component.notes5Form.setValue({ notes: 'Corrective plan' });
    expect(component.disciplinePayload(5)).toEqual({ notes: 'Corrective plan' });

    component.addPreventionItem();
    component.preventionForm.controls.items
      .at(0)
      .patchValue({ type: 'sop', description: 'Update SOP-12' });
    expect(component.disciplinePayload(7)).toEqual({
      items: [{ type: 'sop', description: 'Update SOP-12', done: false }],
    });

    component.recognitionForm.setValue({ recognition_notes: 'Thanks to the team' });
    expect(component.disciplinePayload(8)).toEqual({ recognition_notes: 'Thanks to the team' });
  });

  it('shows the message of the backend when an incomplete discipline is not advanced', async () => {
    api.advanceEightD.mockReturnValue(
      problem(422, { discipline: ['D4 is incomplete: add the root cause and the escape point'] }),
    );
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    await component.openReport('d-1');
    fixture.detectChanges();

    await component.advance();
    fixture.detectChanges();

    expect(component.workspaceError()).toBe(
      'D4 is incomplete: add the root cause and the escape point',
    );
    expect(html(fixture).querySelector('[data-test="workspace-error"]')).not.toBeNull();
    expect(component.viewing()).toBe(4);
  });

  it('moves the view to the next discipline after an advance', async () => {
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    await component.openReport('d-1');

    await component.advance();

    expect(api.advanceEightD).toHaveBeenCalledWith('d-1');
    expect(component.viewing()).toBe(5);
  });

  it('verifies the effectiveness, closes the report and cancels it', async () => {
    api.cancelEightD.mockReturnValue(
      of({ data: eightD('d-1', { status: 'cancelled' }), message: 'Cancelled' }),
    );
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    await component.openReport('d-1');
    component.view(8);
    component.verifyForm.setValue({ result: 'effective', notes: ' No recurrence in 30 days ' });
    component.closeForm.setValue({ recognition_notes: 'Well done', closure_notes: '' });

    await component.verify();
    await component.closeReport();

    expect(api.verifyEightDEffectiveness).toHaveBeenCalledWith('d-1', {
      result: 'effective',
      notes: 'No recurrence in 30 days',
    });
    expect(api.closeEightD).toHaveBeenCalledWith('d-1', {
      recognition_notes: 'Well done',
      closure_notes: null,
    });

    await component.cancelReport();
    expect(api.cancelEightD).toHaveBeenCalledWith('d-1', undefined);
    expect(component.active()).toBe(false);
  });

  it('creates a report from the list with the NCR ids typed', async () => {
    const fixture = await render(QmcEightDComponent);
    const component = fixture.componentInstance;
    component.showCreate.set(true);
    component.createForm.patchValue({
      title: ' Audit finding ',
      origin: 'audit',
      ncr_ids: '11111111-1111-4111-8111-111111111111, not-an-id',
    });

    expect(component.createPayload()).toEqual({
      origin: 'audit',
      kind: 'corrective',
      leader_id: null,
      target_date: null,
      title: 'Audit finding',
      ncr_ids: ['11111111-1111-4111-8111-111111111111'],
    });

    await component.create();
    expect(api.createEightD).toHaveBeenCalled();
    expect(component.showCreate()).toBe(false);
  });
});

describe('instruments', () => {
  const api = { listInstrumentStatus: vi.fn() };
  const quality = { recordCalibration: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listInstrumentStatus.mockReturnValue(
      of(
        pageOf([
          instrumentStatus(),
          instrumentStatus('i-2', {
            code: 'CAL-2',
            calibration_status: 'calibrated',
            days_to_due: 90,
          }),
        ]),
      ),
    );
    quality.recordCalibration.mockReturnValue(of({ data: { id: 'c-1', result: 'adjusted' } }));
    configure(api, { extra: [{ provide: QualityApiService, useValue: quality }] });
  });

  it('lists the instruments with their calibration status', async () => {
    const element = html(await render(QmcInstrumentsComponent));

    expect(element.textContent).toContain('CAL-1');
    expect(element.textContent).toContain('CAL-2');
  });

  it('logs a calibration through the quality API with decimals as strings', async () => {
    const component = (await render(QmcInstrumentsComponent)).componentInstance;
    component.openCalibration(instrumentStatus());
    component.form.patchValue({
      calibrated_on: '2027-02-01',
      result: 'adjusted',
      as_found_error: 0.2,
      laboratory: ' Lab ',
    });

    component.saveCalibration();

    expect(quality.recordCalibration).toHaveBeenCalledWith('i-1', {
      calibrated_on: '2027-02-01',
      next_due_on: null,
      result: 'adjusted',
      as_found_error: '0.2',
      as_left_error: null,
      laboratory: 'Lab',
      certificate_number: null,
      notes: null,
    });
    expect(component.calibrationOpen()).toBe(false);
    expect(api.listInstrumentStatus).toHaveBeenCalledTimes(2);
  });

  it('warns when the calibration is out of tolerance and keeps the refusal of the API', async () => {
    quality.recordCalibration.mockReturnValueOnce(
      of({ data: { id: 'c-2', result: 'out_of_tolerance' } }),
    );
    const component = (await render(QmcInstrumentsComponent)).componentInstance;
    component.openCalibration(instrumentStatus());
    component.saveCalibration();
    expect(messageSpy.warning).toHaveBeenCalledWith('QUALITY.OUT_OF_TOLERANCE_RAISED');

    quality.recordCalibration.mockReturnValueOnce(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { message: 'Instrument is retired' } }),
      ),
    );
    component.openCalibration(instrumentStatus());
    component.saveCalibration();
    expect(component.formError()).toBe('Instrument is retired');
    expect(component.calibrationOpen()).toBe(true);
  });
});

describe('plant assets', () => {
  const api = {
    getAssetTree: vi.fn(),
    listAssets: vi.fn(),
    getAssetHistory: vi.fn(),
    listAssetReadings: vi.fn(),
    listConditionRules: vi.fn(),
    saveAssetProfile: vi.fn(),
    recordMeter: vi.fn(),
    recordConditionReadings: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    const child = asset('a-2', {
      code: 'PRESS-1.1',
      name: 'Hydraulic unit',
      node_type: 'sub_assembly',
      parent_asset_id: 'a-1',
    });
    api.getAssetTree.mockReturnValue(of([asset('a-1', { children: [child] })]));
    api.listAssets.mockReturnValue(of(pageOf([asset()])));
    api.getAssetHistory.mockReturnValue(
      of({
        asset: asset(),
        plans: [maintenancePlan()],
        work_orders: [workOrder()],
        meter_readings: [],
        condition_readings: [],
        summary: {},
      }),
    );
    api.listAssetReadings.mockReturnValue(of(pageOf([])));
    api.listConditionRules.mockReturnValue(of(pageOf([])));
    api.saveAssetProfile.mockReturnValue(
      of({ data: asset('a-1', { criticality: 'critical' }), message: 'Saved' }),
    );
    api.recordMeter.mockReturnValue(
      of({ data: asset('a-1', { operating_hours: 130 }), message: 'Recorded' }),
    );
    api.recordConditionReadings.mockReturnValue(of({ data: [], message: 'Recorded' }));
    configure(api);
  });

  it('flattens the hierarchy with its depth', () => {
    const rows = flattenAssets([
      asset('a-1', { children: [asset('a-2', { children: [asset('a-3')] })] }),
      asset('a-4'),
    ]);

    expect(rows.map((row) => [row.asset.asset_id, row.depth])).toEqual([
      ['a-1', 0],
      ['a-2', 1],
      ['a-3', 2],
      ['a-4', 0],
    ]);
  });

  it('shows the tree and switches to the list', async () => {
    const fixture = await render(QmcAssetsComponent);
    expect(html(fixture).querySelector('[data-test="asset-tree"]')?.textContent).toContain(
      'PRESS-1.1',
    );

    fixture.componentInstance.setView('list');
    fixture.detectChanges();
    expect(api.listAssets).toHaveBeenCalled();
  });

  it('saves the profile, the meter and a condition reading of the open asset', async () => {
    const component = (await render(QmcAssetsComponent)).componentInstance;
    component.openAsset(asset());

    expect(api.getAssetHistory).toHaveBeenCalledWith('a-1');
    component.profileForm.patchValue({ criticality: 'critical', manufacturer: ' ACME ' });
    expect(component.profilePayload()).toMatchObject({
      criticality: 'critical',
      manufacturer: 'ACME',
      hours_meter_code: 'hours',
      spare_parts: [],
    });
    await component.saveProfile();
    expect(api.saveAssetProfile).toHaveBeenCalledWith(
      'a-1',
      expect.objectContaining({ criticality: 'critical' }),
    );

    component.meterForm.patchValue({ operating_hours: 130 });
    await component.saveMeter();
    expect(api.recordMeter).toHaveBeenCalledWith('a-1', {
      operating_hours: 130,
      cycle_count: null,
      read_at: null,
      notes: null,
    });

    component.readingForm.setValue({ rule_id: 'r-1', value: 7.5 });
    await component.saveReading();
    expect(api.recordConditionReadings).toHaveBeenCalledWith([{ rule_id: 'r-1', value: 7.5 }]);
  });

  it('requires one meter value', async () => {
    const component = (await render(QmcAssetsComponent)).componentInstance;
    component.openAsset(asset());

    expect(component.meterForm.hasError('meterRequired')).toBe(true);
    component.meterForm.patchValue({ cycle_count: 10 });
    expect(component.meterForm.hasError('meterRequired')).toBe(false);
  });
});

describe('maintenance plans and condition rules', () => {
  const api = {
    listPlans: vi.fn(),
    listConditionRules: vi.fn(),
    listConditionReadings: vi.fn(),
    listAssets: vi.fn(),
    createPlan: vi.fn(),
    updatePlan: vi.fn(),
    generateWorkOrder: vi.fn(),
    createConditionRule: vi.fn(),
    updateConditionRule: vi.fn(),
    deleteConditionRule: vi.fn(),
    recordConditionReadings: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listPlans.mockReturnValue(
      of(
        pageOf([
          maintenancePlan(),
          maintenancePlan('mp-2', { name: 'Vibration check', is_due: true }),
        ]),
      ),
    );
    api.listConditionRules.mockReturnValue(of(pageOf([])));
    api.listConditionReadings.mockReturnValue(of(pageOf([])));
    api.listAssets.mockReturnValue(of(pageOf([asset()])));
    api.createPlan.mockReturnValue(of({ data: maintenancePlan(), message: 'Saved' }));
    api.generateWorkOrder.mockReturnValue(of({ data: workOrder(), message: 'Work order created' }));
    api.createConditionRule.mockReturnValue(of({ data: {}, message: 'Saved' }));
    api.recordConditionReadings.mockReturnValue(of({ data: [], message: 'Recorded' }));
    configure(api);
  });

  it('validates the meter parameters and the order of the thresholds', () => {
    const plan = new FormGroup({
      trigger_type: new FormControl('meter'),
      meter_code: new FormControl(''),
      meter_interval_units: new FormControl<number | null>(null),
    });
    expect(meterComplete(plan)).toEqual({ meterRequired: true });
    plan.patchValue({ meter_code: 'hours', meter_interval_units: 500 });
    expect(meterComplete(plan)).toBeNull();
    plan.patchValue({ trigger_type: 'time', meter_code: '', meter_interval_units: null });
    expect(meterComplete(plan)).toBeNull();

    const rule = new FormGroup({
      direction: new FormControl('above'),
      warning_threshold: new FormControl(80),
      critical_threshold: new FormControl(70),
    });
    expect(thresholdsOrdered(rule)).toEqual({ thresholdOrder: true });
    rule.patchValue({ critical_threshold: 95 });
    expect(thresholdsOrdered(rule)).toBeNull();
    rule.patchValue({ direction: 'below', warning_threshold: 20, critical_threshold: 30 });
    expect(thresholdsOrdered(rule)).toEqual({ thresholdOrder: true });
  });

  it('lists the plans and flags the ones that are due', async () => {
    const element = html(await render(QmcPlansComponent));

    expect(element.textContent).toContain('Monthly lubrication');
    expect(element.textContent).toContain('Vibration check');
    expect(element.textContent).toContain('LOTO');
  });

  it('builds the schedule of a meter based plan with its safety data and checklist', async () => {
    const component = (await render(QmcPlansComponent)).componentInstance;
    component.openCreatePlan();
    component.planForm.patchValue({
      asset_id: 'a-1',
      name: ' Spindle service ',
      trigger_type: 'time_or_meter',
      meter_code: 'hours',
      meter_interval_units: 500,
      recurrence_unit: 'quarterly',
      recurrence_interval: 2,
      loto_required: true,
      required_skills: 'mechanic, electrician',
    });
    component.addChecklistItem('Check belts', true);

    expect(component.planForm.valid).toBe(true);
    expect(component.planPayload()).toMatchObject({
      asset_id: 'a-1',
      name: 'Spindle service',
      trigger_type: 'time_or_meter',
      meter_code: 'hours',
      meter_interval_units: 500,
      recurrence_unit: 'quarterly',
      recurrence_interval: 2,
      loto_required: true,
      required_skills: ['mechanic', 'electrician'],
      checklist: [{ title: 'Check belts', required: true, sort: 0 }],
    });

    await component.savePlan();
    expect(api.createPlan).toHaveBeenCalled();
  });

  it('blocks a meter based plan without the meter code', async () => {
    const component = (await render(QmcPlansComponent)).componentInstance;
    component.openCreatePlan();
    component.planForm.patchValue({
      asset_id: 'a-1',
      name: 'Plan',
      trigger_type: 'meter',
      meter_code: '',
    });

    expect(component.planForm.hasError('meterRequired')).toBe(true);
    expect(component.planForm.invalid).toBe(true);
  });

  it('generates a work order now and opens the work orders', async () => {
    const component = (await render(QmcPlansComponent)).componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await component.generate(maintenancePlan());

    expect(api.generateWorkOrder).toHaveBeenCalledWith('mp-1');
    expect(navigate).toHaveBeenCalledWith(['/qmc/work-orders']);
  });

  it('creates a condition rule and enters a reading', async () => {
    const component = (await render(QmcPlansComponent)).componentInstance;
    component.openCreateRule();
    component.ruleForm.patchValue({
      asset_id: 'a-1',
      name: 'Bearing vibration',
      parameter_code: 'vib',
      direction: 'above',
      warning_threshold: 4,
      critical_threshold: 7,
      auto_work_order: true,
    });

    await component.saveRule();
    expect(api.createConditionRule).toHaveBeenCalledWith(
      expect.objectContaining({
        asset_id: 'a-1',
        parameter_code: 'vib',
        warning_threshold: 4,
        critical_threshold: 7,
        auto_work_order: true,
        plan_id: null,
      }),
    );

    component.readingForm.setValue({ rule_id: 'r-1', value: 5.2 });
    await component.saveReading();
    expect(api.recordConditionReadings).toHaveBeenCalledWith([{ rule_id: 'r-1', value: 5.2 }]);
  });
});

describe('work orders', () => {
  const api = {
    listWorkOrders: vi.fn(),
    getWorkOrderBoard: vi.fn(),
    getWorkOrder: vi.fn(),
    listAssets: vi.fn(),
    createWorkOrder: vi.fn(),
    updateWorkOrderDetails: vi.fn(),
    startWorkOrder: vi.fn(),
    toggleWorkOrderTask: vi.fn(),
    consumeWorkOrderPart: vi.fn(),
    logWorkOrderDowntime: vi.fn(),
    waitForParts: vi.fn(),
    completeWorkOrder: vi.fn(),
    verifyWorkOrder: vi.fn(),
    cancelWorkOrder: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.listWorkOrders.mockReturnValue(
      of(
        pageOf([
          workOrder(),
          workOrder('wo-2', {
            work_order_number: 'WO-0002',
            status: 'scheduled',
            is_overdue: true,
          }),
        ]),
      ),
    );
    api.getWorkOrderBoard.mockReturnValue(
      of({
        scheduled: [workOrder('wo-2', { status: 'scheduled' })],
        in_progress: [workOrder()],
        completed: [],
      }),
    );
    api.getWorkOrder.mockReturnValue(of(workOrder()));
    api.listAssets.mockReturnValue(of(pageOf([asset()])));
    api.createWorkOrder.mockReturnValue(
      of({ data: workOrder('wo-3', { status: 'scheduled' }), message: 'Created' }),
    );
    api.toggleWorkOrderTask.mockReturnValue(
      of({ data: workOrder('wo-1', { required_tasks_pending: 0 }), message: 'Toggled' }),
    );
    api.logWorkOrderDowntime.mockReturnValue(
      of({ data: workOrder('wo-1', { manual_downtime_minutes: 30 }), message: 'Logged' }),
    );
    api.consumeWorkOrderPart.mockReturnValue(of({ data: workOrder(), message: 'Consumed' }));
    api.completeWorkOrder.mockReturnValue(
      of({ data: workOrder('wo-1', { status: 'completed' }), message: 'Completed' }),
    );
    api.startWorkOrder.mockReturnValue(of({ data: workOrder(), message: 'Started' }));
    configure(api);
  });

  it('shows the table and the Kanban board from the same filters', async () => {
    const fixture = await render(QmcWorkOrdersComponent);
    expect(html(fixture).textContent).toContain('WO-0002');

    await fixture.componentInstance.store.setView('board');
    fixture.detectChanges();

    expect(api.getWorkOrderBoard).toHaveBeenCalled();
    expect(html(fixture).querySelectorAll('[data-test="board-card"]')).toHaveLength(2);
  });

  it('opens a breakdown form from the quick action', async () => {
    TestBed.resetTestingModule();
    configure(api, { query: { new: 'breakdown' } });

    const component = (await render(QmcWorkOrdersComponent)).componentInstance;

    expect(component.drawerOpen()).toBe(true);
    expect(component.mode()).toBe('create');
    expect(component.detailsForm.controls.kind.value).toBe('breakdown');
    expect(component.detailsForm.controls.stops_asset.value).toBe(true);
  });

  it('creates a work order with its initial tasks', async () => {
    const component = (await render(QmcWorkOrdersComponent)).componentInstance;
    component.openCreate('breakdown');
    component.detailsForm.patchValue({
      asset_id: 'a-1',
      problem_description: 'Jam',
      tasks: 'Isolate\n\n Clear the jam ',
    });

    expect(component.detailsPayload()).toMatchObject({
      asset_id: 'a-1',
      kind: 'breakdown',
      priority: 'high',
      problem_description: 'Jam',
      stops_asset: true,
      tasks: [
        { title: 'Isolate', is_required: true },
        { title: 'Clear the jam', is_required: true },
      ],
    });

    await component.saveDetails();
    expect(api.createWorkOrder).toHaveBeenCalled();
    expect(component.mode()).toBe('edit');
  });

  it('executes the work order: tasks, downtime, part and completion', async () => {
    const component = (await render(QmcWorkOrdersComponent)).componentInstance;
    await component.openWorkOrder('wo-1');

    expect(component.actions()).toMatchObject({ complete: true, tasks: true, start: false });
    await component.run(component.store.toggleTask('wo-1', 't-2'));
    expect(api.toggleWorkOrderTask).toHaveBeenCalledWith('wo-1', 't-2');

    component.downtimeForm.setValue({ minutes: 30 });
    await component.logDowntime();
    expect(api.logWorkOrderDowntime).toHaveBeenCalledWith('wo-1', 30);

    component.partForm.setValue({
      product_id: '11111111-1111-4111-8111-111111111111',
      quantity: 2,
      warehouse_id: '',
    });
    await component.consumePart();
    expect(api.consumeWorkOrderPart).toHaveBeenCalledWith('wo-1', {
      product_id: '11111111-1111-4111-8111-111111111111',
      quantity: 2,
      warehouse_id: null,
    });

    component.detailsForm.patchValue({ cause: 'Wear', remedy: 'Replace', failure_code: 'F-12' });
    component.completeForm.patchValue({ labor_cost: 80, resolution_notes: 'Fixed' });
    await component.complete();
    expect(api.completeWorkOrder).toHaveBeenCalledWith(
      'wo-1',
      expect.objectContaining({
        labor_cost: 80,
        resolution_notes: 'Fixed',
        cause: 'Wear',
        remedy: 'Replace',
        failure_code: 'F-12',
      }),
    );
    expect(component.store.selected()?.status).toBe('completed');
    expect(component.actions().verify).toBe(true);
  });

  it('shows the refusal of the API when the completion is refused', async () => {
    api.completeWorkOrder.mockReturnValue(problem(422, { tasks: ['Required tasks are pending'] }));
    const component = (await render(QmcWorkOrdersComponent)).componentInstance;
    await component.openWorkOrder('wo-1');

    await component.complete();

    expect(component.workspaceError()).toBe('Required tasks are pending');
    expect(component.store.selected()?.status).toBe('in_progress');
  });

  it('ignores onPageChange for the current page and reloads on a new page', async () => {
    const component = (await render(QmcWorkOrdersComponent)).componentInstance;
    api.listWorkOrders.mockClear();

    component.onPageChange(1);
    expect(api.listWorkOrders).not.toHaveBeenCalled();

    component.onPageChange(2);
    expect(api.listWorkOrders).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
  });
});
