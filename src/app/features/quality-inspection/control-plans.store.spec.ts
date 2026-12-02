import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QualityInspectionApiService } from '@core';
import { ControlPlansStore } from './control-plans.store';

const list = (data: unknown[]) =>
  of({
    success: true,
    message: '',
    data,
    meta: { current_page: 1, per_page: 50, total: data.length, last_page: 1 },
  });
const ok = of({ success: true, message: '', data: {} });

describe('ControlPlansStore', () => {
  const api = {
    listControlPlans: vi.fn(),
    createControlPlan: vi.fn(),
    updateControlPlan: vi.fn(),
    deleteControlPlan: vi.fn(),
    newControlPlanVersion: vi.fn(),
    previewAql: vi.fn(),
  };
  let store: InstanceType<typeof ControlPlansStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.listControlPlans.mockReturnValue(list([{ id: 'p1', code: 'PL-1' }]));
    TestBed.configureTestingModule({
      providers: [ControlPlansStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(ControlPlansStore);
  });

  it('loads the plans with the filters and keeps them for the next reload', async () => {
    await store.load({ stage: 'pre_shipment', per_page: 50 });

    expect(api.listControlPlans).toHaveBeenLastCalledWith({ stage: 'pre_shipment', per_page: 50 });
    expect(store.plans()).toHaveLength(1);
    expect(store.meta()?.total).toBe(1);

    await store.load();
    expect(api.listControlPlans).toHaveBeenLastCalledWith({ stage: 'pre_shipment', per_page: 50 });
  });

  it('keeps the error key of a failed list', async () => {
    api.listControlPlans.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 500, error: { error_key: 'QI.ERR.plan_inactive' } }),
      ),
    );

    await store.load();

    expect(store.error()).toBe('QI.ERR.plan_inactive');
    expect(store.loading()).toBe(false);
  });

  it('creates a plan and reloads the list', async () => {
    api.createControlPlan.mockReturnValue(ok);
    const payload = {
      code: 'PL-2',
      name: 'Plan',
      product_id: 'prod',
      product_category_id: null,
      trigger_stage: 'inbound_goods_receipt' as const,
      sampling_method: 'every_unit' as const,
      sampling_every_n: null,
      aql: null,
      inspection_level: 'II' as const,
      is_active: true,
      is_mandatory: true,
      instructions: null,
    };

    const outcome = await store.create(payload);

    expect(outcome.ok).toBe(true);
    expect(api.createControlPlan).toHaveBeenCalledWith(payload);
    expect(api.listControlPlans).toHaveBeenCalledTimes(1);
  });

  it('leaves the code out of an update because a plan never changes it', async () => {
    api.updateControlPlan.mockReturnValue(ok);

    await store.update('p1', {
      code: 'PL-1',
      name: 'Renamed',
      product_id: null,
      product_category_id: 'cat',
      trigger_stage: 'pre_shipment',
      sampling_method: 'periodic_every_n',
      sampling_every_n: 5,
      aql: null,
      inspection_level: 'II',
      is_active: true,
      is_mandatory: false,
      instructions: null,
    });

    const sent = api.updateControlPlan.mock.calls[0][1] as Record<string, unknown>;
    expect(sent['code']).toBeUndefined();
    expect(sent['name']).toBe('Renamed');
  });

  it('answers a refused delete with the key of the API code', async () => {
    api.deleteControlPlan.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: { code: 'plan_in_use', error_key: 'QI.ERR.plan_in_use' },
          }),
      ),
    );

    const outcome = await store.remove('p1');

    expect(outcome.ok).toBe(false);
    expect(outcome.errorKey).toBe('QI.ERR.plan_in_use');
    expect(store.saving()).toBe(false);
  });

  it('creates a new version', async () => {
    api.newControlPlanVersion.mockReturnValue(ok);

    expect((await store.newVersion('p1')).ok).toBe(true);
    expect(api.newControlPlanVersion).toHaveBeenCalledWith('p1');
  });

  it('shows the ISO 2859 plan of the AQL and clears it when the combination is refused', async () => {
    api.previewAql.mockReturnValue(
      of({
        success: true,
        message: '',
        data: {
          code_letter: 'H',
          sample_size: 50,
          accept: 1,
          reject: 2,
          aql: 1.5,
          inspection_level: 'II',
          lot_size: 500,
          full_inspection: false,
        },
      }),
    );
    await store.previewAql({ lot_size: 500, aql: 1.5, level: 'II' });
    expect(store.aqlPreview()?.sample_size).toBe(50);

    api.previewAql.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422 })));
    await store.previewAql({ lot_size: 0, aql: 1.5, level: 'II' });
    expect(store.aqlPreview()).toBeNull();
  });
});
