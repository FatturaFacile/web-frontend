import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QiControlPlan, QiSpcChart, QualityInspectionApiService } from '@core';
import { quantitativeParameters, SpcStore } from './spc.store';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const plan = (id: string, active: boolean, types: string[]): QiControlPlan =>
  ({
    id,
    code: id,
    version: 1,
    is_active: active,
    product_id: null,
    parameters: types.map((type, index) => ({
      id: `${id}-p${index}`,
      name: `P${index}`,
      check_type: type,
      unit: 'mm',
      nominal_value: 10,
      lower_limit: 9,
      upper_limit: 11,
    })),
  }) as unknown as QiControlPlan;

describe('SpcStore', () => {
  const api = { listControlPlans: vi.fn(), getSpcChart: vi.fn() };
  let store: InstanceType<typeof SpcStore>;

  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    TestBed.configureTestingModule({
      providers: [SpcStore, { provide: QualityInspectionApiService, useValue: api }],
    });
    store = TestBed.inject(SpcStore);
  });

  it('offers only the quantitative parameters of the active plans', () => {
    const options = quantitativeParameters([
      plan('A', true, ['quantitative_measurement', 'pass_fail_visual']),
      plan('B', false, ['quantitative_measurement']),
    ]);

    expect(options.map((option) => option.id)).toEqual(['A-p0']);
    expect(options[0]).toMatchObject({ planCode: 'A', lsl: 9, usl: 11, nominal: 10 });
  });

  it('loads the parameters from the active plans', async () => {
    api.listControlPlans.mockReturnValue(envelope([plan('A', true, ['quantitative_measurement'])]));

    await store.loadParameters();

    expect(api.listControlPlans).toHaveBeenCalledWith({ active: true, per_page: 100 });
    expect(store.parameters()).toHaveLength(1);
  });

  it('loads the chart of a parameter and colours the capability by Cpk', async () => {
    const chart = { points: [], cpk: 0.8, cp: 1.1 } as unknown as QiSpcChart;
    api.getSpcChart.mockReturnValue(envelope(chart));

    await store.loadChart({ parameter_id: 'a', from: '2026-01-01' });

    expect(api.getSpcChart).toHaveBeenCalledWith({ parameter_id: 'a', from: '2026-01-01' });
    expect(store.chart()?.cpk).toBe(0.8);
    expect(store.capabilityColor()).toBe('red');

    api.getSpcChart.mockReturnValue(envelope({ ...chart, cpk: 1.5 }));
    await store.loadChart({ parameter_id: 'a' });
    expect(store.capabilityColor()).toBe('green');
  });

  it('clears the chart and keeps the error key when the API refuses the parameter', async () => {
    api.getSpcChart.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 422,
            error: {
              code: 'parameter_not_quantitative',
              error_key: 'QI.ERR.parameter_not_quantitative',
            },
          }),
      ),
    );

    await store.loadChart({ parameter_id: 'x' });

    expect(store.chart()).toBeNull();
    expect(store.error()).toBe('QI.ERR.parameter_not_quantitative');
    store.clearChart();
    expect(store.query()).toBeNull();
  });
});
