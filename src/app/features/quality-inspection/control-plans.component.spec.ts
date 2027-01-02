import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  CatalogApiService,
  CrmApiService,
  PermissionsService,
  ProductCatalogApiService,
  QualityInspectionApiService,
  SettingsApiService,
} from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlPlansComponent } from './control-plans.component';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const plan = {
  id: 'pl1',
  code: 'CP-1',
  name: 'Inbound check',
  version: 2,
  product_id: 'pr1',
  product_category_id: null,
  trigger_stage: 'inbound_goods_receipt',
  sampling_method: 'iso2859_aql',
  sampling_every_n: null,
  aql: 1,
  inspection_level: null,
  is_active: true,
  is_mandatory: true,
  instructions: null,
  parameters: [
    {
      sequence: 2,
      name: 'Surface',
      check_type: 'pass_fail_visual',
      nominal_value: null,
      lower_limit: null,
      upper_limit: null,
      unit: null,
      is_critical: false,
      instrument_type: null,
    },
    {
      sequence: 1,
      name: 'Length',
      check_type: 'quantitative_measurement',
      nominal_value: 10,
      lower_limit: 9,
      upper_limit: 11,
      unit: 'mm',
      is_critical: true,
      instrument_type: 'caliper',
    },
  ],
};

const categoryPlan = {
  ...plan,
  id: 'pl2',
  code: 'CP-2',
  product_id: null,
  product_category_id: 'cat1',
  sampling_method: 'periodic_every_n',
  sampling_every_n: 5,
};

describe('ControlPlansComponent', () => {
  const createApi = () => ({
    getLookups: vi.fn(() => envelope({ aql_levels: [0.65, 1, 2.5] })),
    listControlPlans: vi.fn(() => envelope([plan, categoryPlan])),
    createControlPlan: vi.fn(() => envelope(plan)),
    updateControlPlan: vi.fn(() => envelope(plan)),
    deleteControlPlan: vi.fn(() => envelope(null)),
    newControlPlanVersion: vi.fn(() => envelope(plan)),
    previewAql: vi.fn(() =>
      envelope({ code_letter: 'J', sample_size: 80, accept: 2, reject: 3, full_inspection: false }),
    ),
  });

  const message = { success: vi.fn(), error: vi.fn() };
  let api: ReturnType<typeof createApi>;
  let fixture: ComponentFixture<ControlPlansComponent>;
  let component: ControlPlansComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: QualityInspectionApiService, useValue: api },
        { provide: SettingsApiService, useValue: {} },
        {
          provide: CatalogApiService,
          useValue: { getCategories: () => envelope([{ id: 'cat1', name: 'Metals' }]) },
        },
        {
          provide: ProductCatalogApiService,
          useValue: {
            listProducts: () => envelope([{ id: 'pr1', sku: 'SKU-1', name: 'Rod' }]),
          },
        },
        { provide: CrmApiService, useValue: {} },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
    fixture = TestBed.createComponent(ControlPlansComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle(fixture);
  });

  it('lists the plans with the product or category they check', () => {
    expect(fixture.nativeElement.textContent).toContain('CP-1');
    expect(component['scopeLabel'](plan as never)).toBe('SKU-1 · Rod');
    expect(component['scopeLabel'](categoryPlan as never)).toBe('Metals');
    expect(component['aqlLevels']()).toEqual([0.65, 1, 2.5]);
    expect(component['productChoices']().map((option) => option.id)).toContain('pr1');
  });

  it('filters the plans by stage, state and text', async () => {
    component['stageFilter'].set('inbound_goods_receipt' as never);
    component['activeFilter'].set(false);
    component['search'].set(' rod ');
    component['reload']();
    await settle(fixture);

    expect(api.listControlPlans).toHaveBeenLastCalledWith({
      per_page: 50,
      stage: 'inbound_goods_receipt',
      active: false,
      q: 'rod',
    });
  });

  it('builds the parameters of a new plan and saves it once complete', async () => {
    component['openCreate']();
    await settle(fixture);
    await component['save']();
    expect(component['drawerFeedback']()?.ok).toBe(false);
    expect(api.createControlPlan).not.toHaveBeenCalled();

    component['patch']({ code: ' NEW ', name: ' New plan ', product_id: 'pr1' });
    component['addDraft']();
    component['addDraft']();
    const [first, second] = component['drafts']();
    component['patchDraft'](first.uid, { name: 'First' });
    component['patchDraft'](second.uid, {
      name: 'Second',
      check_type: 'quantitative_measurement' as never,
    });
    await settle(fixture);
    expect(component['errorsOf'](component['drafts']()[1])).toContain(
      'QI.M.parameter_limit_required',
    );
    component['patchDraft'](second.uid, { lower: 1, upper: 2, unit: ' mm ' });
    component['moveDraft'](1, 0);
    await component['save']();

    expect(api.createControlPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'NEW',
        name: 'New plan',
        product_category_id: null,
        aql: null,
        instructions: null,
        parameters: [
          expect.objectContaining({ name: 'Second', unit: 'mm', sequence: 1 }),
          expect.objectContaining({ name: 'First', lower_limit: null, sequence: 2 }),
        ],
      }),
    );
    expect(component['drawerOpen']()).toBe(false);
    expect(message.success).toHaveBeenCalledTimes(1);

    component['openCreate']();
    component['addDraft']();
    component['removeDraft'](component['drafts']()[0].uid);
    expect(component['drafts']()).toEqual([]);
    component['closeDrawer']();
  });

  it('keeps the parameters of an edited plan unless the builder changed them', async () => {
    component['openEdit'](plan as never);
    await settle(fixture);
    expect(component['drafts']().map((draft) => draft.name)).toEqual(['Length', 'Surface']);
    expect(component['form']().inspection_level).toBe('II');

    await component['save']();
    expect(api.updateControlPlan).toHaveBeenLastCalledWith(
      'pl1',
      expect.not.objectContaining({ parameters: expect.anything() }),
    );

    component['openEdit'](categoryPlan as never);
    expect(component['form']().scope).toBe('category');
    component['removeDraft'](component['drafts']()[0].uid);
    api.updateControlPlan.mockReturnValueOnce(refused());
    await component['save']();

    expect(api.updateControlPlan).toHaveBeenLastCalledWith(
      'pl2',
      expect.objectContaining({ sampling_every_n: 5, parameters: [expect.anything()] }),
    );
    expect(component['drawerOpen']()).toBe(true);
    expect(component['drawerFeedback']()?.ok).toBe(false);
  });

  it('previews the sampling plan of the AQL method', async () => {
    component['openCreate']();
    component['setSampling']('iso2859_aql' as never);
    await settle(fixture);
    expect(component['form']().aql).toBe(1);
    expect(component['store'].aqlPreview()?.sample_size).toBe(80);

    component['previewLot'].set(null);
    component['refreshPreview']();
    expect(component['store'].aqlPreview()).toBeNull();

    const calls = api.previewAql.mock.calls.length;
    component['setSampling']('every_unit' as never);
    expect(api.previewAql.mock.calls.length).toBe(calls);
  });

  it('versions and removes a plan, reporting a refusal', async () => {
    await component['newVersion'](plan as never);
    await component['remove'](plan as never);
    expect(message.success).toHaveBeenCalledTimes(2);

    api.deleteControlPlan.mockReturnValueOnce(refused());
    await component['remove'](plan as never);
    await settle(fixture);

    expect(component['feedback']()?.ok).toBe(false);
  });
});
