import { TestBed } from '@angular/core/testing';
import { NonNullableFormBuilder } from '@angular/forms';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPoolForm, PoolForm, poolFormValueOf } from './job-cost-pool-form';
import { poolFixture } from './job-cost.testing';
import { poolFormOf, poolPayloadOf } from './job-cost.util';

describe('pool configurator form', () => {
  let form: PoolForm;

  beforeEach(() => {
    form = createPoolForm(TestBed.inject(NonNullableFormBuilder));
  });

  it('starts invalid until code and name are filled', () => {
    expect(form.valid).toBe(false);
    form.patchValue({ code: 'WORKSHOP', name: 'Workshop overhead' });
    expect(form.valid).toBe(true);
  });

  it('rejects a code with spaces and one longer than 40 characters', () => {
    form.patchValue({ name: 'Workshop' });

    form.controls.code.setValue('bad code');
    expect(form.controls.code.valid).toBe(false);

    form.controls.code.setValue('A'.repeat(41));
    expect(form.controls.code.valid).toBe(false);

    form.controls.code.setValue('IND-OH_01.a');
    expect(form.controls.code.valid).toBe(true);
  });

  it('accepts GL account filters with a trailing star and rejects a leading one', () => {
    form.patchValue({ code: 'P', name: 'Pool' });

    form.controls.account_codes.setValue('6100*\n6200, 63*');
    expect(form.valid).toBe(true);

    form.controls.account_codes.setValue('*6100');
    expect(form.controls.account_codes.hasError('accountCodes')).toBe(true);
    expect(form.valid).toBe(false);
  });

  it('rejects a fallback key equal to the primary key', () => {
    form.patchValue({
      code: 'P',
      name: 'Pool',
      driver_type: 'machine_hours',
      fallback_driver_type: 'machine_hours',
    });
    expect(form.hasError('fallbackSameAsDriver')).toBe(true);
    expect(form.valid).toBe(false);

    form.controls.fallback_driver_type.setValue('direct_labor_hours');
    expect(form.hasError('fallbackSameAsDriver')).toBe(false);
    expect(form.valid).toBe(true);
  });

  it('loads an existing pool and produces the API payload', () => {
    form.reset(poolFormOf(poolFixture({ description: 'Shop floor' })));

    expect(form.valid).toBe(true);
    expect(poolPayloadOf(poolFormValueOf(form))).toMatchObject({
      code: 'WORKSHOP',
      description: 'Shop floor',
      driver_type: 'machine_hours',
      source_account_codes: ['6100*', '6200'],
      eligibility_filters: { project_types: [], statuses: [], excluded_project_ids: [] },
    });
  });
});
