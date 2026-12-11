import { FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { EamAssetFormComponent } from './eam-asset-form.component';
import { counterPayload } from './eam-counter-modal.component';
import { kitPayload, EamPlanFormComponent } from './eam-plan-form.component';
import { renderEam, type } from './eam-render.testing';
import {
  inspectionPayload,
  InspectionDraft,
  isInspectionValid,
} from './eam-safety-forms.component';
import { EamAssetsStore, EamPlansStore } from './eam.stores';
import { node, plan } from './eam.testing';

/** The reactive forms of the components are protected: the specs reach them to fill the values a user would type. */
const formOf = (component: unknown): FormGroup => (component as { form: FormGroup }).form;

const click = (element: HTMLElement | null): void => {
  if (element === null) {
    throw new Error('missing element');
  }
  element.click();
};

describe('payload builders of the forms', () => {
  it('builds the kit lines without the rows that miss an item or a quantity', () => {
    expect(
      kitPayload([
        { warehouse_item_id: 'i1', quantity: 2, label: 'a' },
        { warehouse_item_id: null, quantity: 2, label: '' },
        { warehouse_item_id: 'i2', quantity: 0, label: 'b' },
      ]),
    ).toEqual([{ warehouse_item_id: 'i1', quantity: 2 }]);
  });

  it('builds the counters payload with absolute values', () => {
    expect(
      counterPayload({
        mode: 'set',
        hours: 1200,
        strokes: 50_000,
        metrics: [
          { key: ' vibration ', value: 3.2 },
          { key: '', value: 1 },
          { key: 'temp', value: null },
        ],
        source: 'manual',
        recordedAt: null,
      }),
    ).toEqual({
      source: 'manual',
      running_hours: 1200,
      cycles_stroke: 50_000,
      iot_metrics: { vibration: 3.2 },
    });
  });

  it('builds the counters payload with deltas and leaves blank counters out', () => {
    expect(
      counterPayload({
        mode: 'add',
        hours: 8,
        strokes: null,
        metrics: [],
        source: 'mes',
        recordedAt: new Date('2026-03-02T10:00:00Z'),
      }),
    ).toEqual({ source: 'mes', running_hours_delta: 8, recorded_at: '2026-03-02T10:00:00.000Z' });
    expect(
      counterPayload({
        mode: 'add',
        hours: null,
        strokes: 120,
        metrics: [],
        source: 'iot',
        recordedAt: null,
      }),
    ).toEqual({ source: 'iot', cycles_stroke_delta: 120 });
  });

  const draft = (overrides: Partial<InspectionDraft> = {}): InspectionDraft => ({
    assetId: 'a1',
    jurisdiction: 'IT_DLGS81',
    inspectionType: ' Art. 71 check ',
    outcome: 'Compliant',
    templateCode: null,
    results: {},
    nextDate: null,
    inspectorName: ' A. Rossi ',
    inspectorBody: ' INAIL ',
    notes: '',
    ...overrides,
  });

  it('needs the asset, the type, the outcome and the inspector to record an inspection', () => {
    expect(isInspectionValid(draft())).toBe(true);
    expect(isInspectionValid(draft({ assetId: null }))).toBe(false);
    expect(isInspectionValid(draft({ inspectionType: ' ' }))).toBe(false);
    expect(isInspectionValid(draft({ outcome: null }))).toBe(false);
    expect(isInspectionValid(draft({ inspectorName: '' }))).toBe(false);
    expect(isInspectionValid(draft({ inspectorBody: '' }))).toBe(false);
  });

  it('builds the inspection payload with the checklist only when a template is chosen', () => {
    expect(inspectionPayload(draft())).toEqual({
      asset_id: 'a1',
      jurisdiction: 'IT_DLGS81',
      inspection_type: 'Art. 71 check',
      outcome: 'Compliant',
      inspector_name: 'A. Rossi',
      inspector_license_or_body: 'INAIL',
    });
    expect(
      inspectionPayload(
        draft({
          templateCode: 'INS-IT',
          results: { '1': true, '2': false },
          nextDate: new Date(2027, 2, 2),
          notes: ' ok ',
        }),
      ),
    ).toMatchObject({
      checklist_template_code: 'INS-IT',
      checklist_results: { '1': true, '2': false },
      next_mandatory_inspection_date: '2027-03-02',
      notes: 'ok',
    });
  });
});

describe('EamPlanFormComponent', () => {
  const answer = (): unknown => [];

  it('shows the interval fields of the chosen trigger type', async () => {
    const view = await renderEam(EamPlanFormComponent, answer, { visible: true }, [EamPlansStore]);
    await view.settle();

    expect(view.query('plan-form')).not.toBeNull();
    expect(view.query('plan-calendar-days')).not.toBeNull();
    expect(view.query('plan-hours')).toBeNull();

    const form = formOf(view.fixture.componentInstance);
    form.controls['trigger_type']?.setValue('RunningHoursInterval');
    await view.settle(1);

    expect(view.query('plan-calendar-days')).toBeNull();
    expect(view.query('plan-hours')).not.toBeNull();

    form.controls['trigger_type']?.setValue('ProductionStrokesInterval');
    await view.settle(1);

    expect(view.query('plan-strokes')).not.toBeNull();

    form.controls['trigger_type']?.setValue('IoTThreshold_Mod163');
    await view.settle(1);

    expect(view.query('plan-iot-key')).not.toBeNull();
    expect(view.query('plan-iot-threshold')).not.toBeNull();
    expect(view.query('plan-strokes')).toBeNull();
  });

  it('keeps the save disabled until the trigger interval is filled', async () => {
    const view = await renderEam(EamPlanFormComponent, answer, { visible: true }, [EamPlansStore]);
    await view.settle();
    const form = formOf(view.fixture.componentInstance);

    form.patchValue({ asset_id: 'a1', plan_code: 'PM-1', title: 'Lubrication' });
    await view.settle(1);

    expect((view.query('plan-save') as HTMLButtonElement).disabled).toBe(true);

    form.patchValue({ calendar_interval_days: 30 });
    await view.settle(1);

    expect((view.query('plan-save') as HTMLButtonElement).disabled).toBe(false);
  });

  it('builds the checklist, the kit and the LOTO procedure and posts them', async () => {
    const view = await renderEam(
      EamPlanFormComponent,
      (request) => (request.request.method === 'POST' ? plan('new') : []),
      { visible: true },
      [EamPlansStore],
    );
    await view.settle();
    const form = formOf(view.fixture.componentInstance);

    form.patchValue({
      asset_id: 'a1',
      plan_code: 'PM-9',
      title: 'Gearbox service',
      trigger_type: 'RunningHoursInterval',
      hours_interval: 500,
    });

    click(view.query('plan-add-task'));
    click(view.query('plan-add-task'));
    await view.settle(1);

    const steps = view.query('plan-checklist')?.querySelectorAll('input[nz-input]') ?? [];
    expect(steps).toHaveLength(2);
    type(steps[0] as HTMLElement, 'Drain the oil');
    type(steps[1] as HTMLElement, '');
    await view.settle(1);

    click(
      view.query('plan-requires-loto')?.querySelector('button') ?? view.query('plan-requires-loto'),
    );
    await view.settle(1);

    expect(view.query('plan-loto')).not.toBeNull();
    click(view.query('plan-add-loto'));
    await view.settle(1);
    const lotoInputs = Array.from(
      view.query('plan-loto')?.parentElement?.querySelectorAll('.step-row input') ?? [],
    );
    type(lotoInputs[lotoInputs.length - 1] as HTMLElement, 'Open the isolator');
    await view.settle(1);

    expect((view.query('plan-save') as HTMLButtonElement).disabled).toBe(false);
    click(view.query('plan-save'));
    await view.settle();

    const body = view.bodies.get('POST /api/v1/eam/preventive-plans')?.[0];

    expect(body).toMatchObject({
      asset_id: 'a1',
      plan_code: 'PM-9',
      trigger_type: 'RunningHoursInterval',
      hours_interval: 500,
      calendar_interval_days: null,
      // The blank second step is dropped and the steps keep their numbers.
      checklist_tasks: [{ step: 1, description: 'Drain the oil', mandatory: true }],
      requires_loto: true,
      safety_lockout_procedure_loto: {
        template_code: null,
        steps: [{ step: 1, text: 'Open the isolator' }],
      },
    });
  });

  it('fills the form from the plan being edited', async () => {
    const view = await renderEam(
      EamPlanFormComponent,
      answer,
      {
        visible: true,
        plan: plan('p1', {
          trigger_type: 'IoTThreshold_Mod163',
          iot_metric_key: 'vibration',
          iot_threshold_value: 7.5,
          calendar_interval_days: null,
          checklist_tasks: [{ step: 1, description: 'Check bearings', mandatory: false }],
        }),
      },
      [EamPlansStore],
    );
    await view.settle();

    expect(formOf(view.fixture.componentInstance).getRawValue()).toMatchObject({
      plan_code: 'PM-p1',
      iot_metric_key: 'vibration',
      iot_threshold_value: 7.5,
    });
    expect(view.query('plan-iot-key')).not.toBeNull();
    expect(view.query('plan-checklist')?.querySelectorAll('input[nz-input]')).toHaveLength(1);
  });
});

describe('EamAssetFormComponent', () => {
  const tree = [node('plant', [], { hierarchy_level: 'plant', asset_code: 'PL-1', name: 'Plant' })];

  it('posts the asset with the tax credit programme and the sworn appraisal', async () => {
    const view = await renderEam(
      EamAssetFormComponent,
      (request) => {
        const url = request.request.url;
        if (request.request.method === 'POST') {
          return node('new', []);
        }
        return url.endsWith('/assets/tree') ? tree : [];
      },
      { visible: true },
      [EamAssetsStore],
    );
    const store = view.fixture.debugElement.injector.get(EamAssetsStore);
    const loading = store.loadTree();
    await view.settle();
    await loading;
    const form = formOf(view.fixture.componentInstance);

    expect((view.query('asset-save') as HTMLButtonElement).disabled).toBe(true);

    form.patchValue({
      asset_code: 'M-100',
      name: 'Hydraulic press',
      hierarchy_level: 'machine',
      criticality_class: 'A_CriticalBottleneck',
      jurisdiction: 'CH_SUVA',
      replacement_value: 250000,
      tax_credit_program: 'industria_4_0',
      sworn_appraisal_reference: ' PERIZIA-2026/14 ',
    });
    await view.settle(1);

    expect((view.query('asset-save') as HTMLButtonElement).disabled).toBe(false);
    expect(view.query('appraisal-warning')).toBeNull();

    click(view.query('asset-save'));
    await view.settle();

    expect(view.bodies.get('POST /api/v1/eam/assets')?.[0]).toMatchObject({
      asset_code: 'M-100',
      name: 'Hydraulic press',
      hierarchy_level: 'machine',
      criticality_class: 'A_CriticalBottleneck',
      jurisdiction: 'CH_SUVA',
      replacement_value: 250000,
      tax_credit_program: 'industria_4_0',
      sworn_appraisal_reference: 'PERIZIA-2026/14',
      asset_tag_qr: null,
      parent_asset_id: null,
    });
  });

  it('warns when a tax credit programme has no sworn appraisal reference yet', async () => {
    const view = await renderEam(EamAssetFormComponent, () => [], { visible: true }, [
      EamAssetsStore,
    ]);
    await view.settle();

    formOf(view.fixture.componentInstance).patchValue({ tax_credit_program: 'transizione_5_0' });
    await view.settle(1);

    expect(view.query('appraisal-warning')).not.toBeNull();
  });

  it('updates an existing asset with PUT', async () => {
    const view = await renderEam(
      EamAssetFormComponent,
      (request) => (request.request.method === 'PUT' ? node('a1') : []),
      { visible: true, asset: node('a1', [], { asset_code: 'M-a1', name: 'Old name' }) },
      [EamAssetsStore],
    );
    await view.settle();

    expect(formOf(view.fixture.componentInstance).getRawValue()).toMatchObject({
      asset_code: 'M-a1',
      name: 'Old name',
    });

    formOf(view.fixture.componentInstance).patchValue({ name: 'New name' });
    await view.settle(1);
    click(view.query('asset-save'));
    await view.settle();

    expect(view.bodies.get('PUT /api/v1/eam/assets/a1')?.[0]).toMatchObject({ name: 'New name' });
  });
});
