import {
  AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { JobCostDriverType, JobCostTier } from '@core';
import {
  accountCodesValid,
  DEFAULT_POOL_FORM,
  parseAccountCodes,
  POOL_CODE_PATTERN,
  PoolFormValue,
} from './job-cost.util';

/** Every typed GL account filter must be a code or a prefix with a trailing `*`. */
export const accountCodesValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null =>
  accountCodesValid(parseAccountCodes(String(control.value ?? ''))) ? null : { accountCodes: true };

/** The fallback key must differ from the primary key (it applies when the primary base of the period is zero). */
export const fallbackDiffersValidator: ValidatorFn = (
  group: AbstractControl,
): ValidationErrors | null => {
  const driver = group.get('driver_type')?.value as JobCostDriverType | null | undefined;
  const fallback = group.get('fallback_driver_type')?.value as JobCostDriverType | null | undefined;
  return fallback !== null && fallback !== undefined && fallback === driver
    ? { fallbackSameAsDriver: true }
    : null;
};

/** Strictly typed reactive form of the pool configurator, with the same rules as the API (`SavePoolRequest`). */
export function createPoolForm(fb: NonNullableFormBuilder) {
  return fb.group(
    {
      code: [
        DEFAULT_POOL_FORM.code,
        [Validators.required, Validators.maxLength(40), Validators.pattern(POOL_CODE_PATTERN)],
      ],
      name: [DEFAULT_POOL_FORM.name, [Validators.required, Validators.maxLength(160)]],
      description: [DEFAULT_POOL_FORM.description, [Validators.maxLength(2000)]],
      cost_tier: fb.control<JobCostTier>(DEFAULT_POOL_FORM.cost_tier, Validators.required),
      driver_type: fb.control<JobCostDriverType>(
        DEFAULT_POOL_FORM.driver_type,
        Validators.required,
      ),
      fallback_driver_type: new FormControl<JobCostDriverType | null>(null),
      account_codes: [DEFAULT_POOL_FORM.account_codes, [accountCodesValidator]],
      source_cost_center_ids: fb.control<string[]>([]),
      project_types: fb.control<string[]>([]),
      statuses: fb.control<string[]>([]),
      excluded_project_ids: fb.control<string[]>([]),
      is_active: [DEFAULT_POOL_FORM.is_active],
    },
    { validators: [fallbackDiffersValidator] },
  );
}

export type PoolForm = ReturnType<typeof createPoolForm>;

/** Current value of the form as the plain `PoolFormValue` the util turns into the API payload. */
export function poolFormValueOf(form: PoolForm): PoolFormValue {
  return form.getRawValue();
}
