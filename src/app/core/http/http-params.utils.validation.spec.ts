import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { applyServerErrors, serverErrorMessage } from './http-params.utils';

const problem = (status: number, errors: Record<string, string[]>) =>
  new HttpErrorResponse({ status, error: { title: 'Invalid', status, errors } });

describe('applyServerErrors with the API problem details', () => {
  it.each([400, 422])('binds the field errors of a %i response', (status) => {
    const form = new FormGroup({ name: new FormControl('') });

    const unmapped = applyServerErrors(
      form,
      problem(status, { name: ['Required'], other: ['Bad'] }),
    );

    expect(serverErrorMessage(form, 'name')).toBe('Required');
    expect(unmapped).toEqual(['Bad']);
  });

  it('matches a camelCase control for a snake_case field', () => {
    const form = new FormGroup({ paymentTerms: new FormControl('') });

    applyServerErrors(form, problem(422, { payment_terms: ['Unknown'] }));

    expect(serverErrorMessage(form, 'paymentTerms')).toBe('Unknown');
  });

  it('ignores other statuses', () => {
    const form = new FormGroup({ name: new FormControl('') });

    expect(applyServerErrors(form, problem(409, { name: ['Taken'] }))).toEqual([]);
    expect(serverErrorMessage(form, 'name')).toBeNull();
  });
});
