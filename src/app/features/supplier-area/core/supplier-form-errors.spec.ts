import { FormControl, Validators } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { i18nStub } from '../testing/supplier-area-fixtures';
import { SupplierFormErrors } from './supplier-form-errors';

describe('SupplierFormErrors', () => {
  let errors: SupplierFormErrors;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: I18nService,
          useValue: i18nStub({
            'SUPPLIER_AREA.VALIDATION.REQUIRED': 'Required',
            'SUPPLIER_AREA.VALIDATION.QUANTITY_BELOW_RECEIVED': 'Below {{received}}',
          }),
        },
      ],
    });
    errors = TestBed.inject(SupplierFormErrors);
  });

  it('says nothing about a control the user has not touched', () => {
    const control = new FormControl('', Validators.required);
    expect(errors.of(control)).toBeNull();
    control.markAsTouched();
    expect(errors.of(control)).toBe('Required');
  });

  it('says nothing for a valid control and for null', () => {
    const control = new FormControl('x', Validators.required);
    control.markAsTouched();
    expect(errors.of(control)).toBeNull();
    expect(errors.of(null)).toBeNull();
  });

  it('shows the server message first', () => {
    const control = new FormControl('');
    control.setErrors({ serverError: 'Taken', required: true });
    control.markAsDirty();
    expect(errors.of(control)).toBe('Taken');
  });

  it('fills the parameters of an error', () => {
    expect(errors.describe({ quantityBelowReceived: { received: 4 } })).toBe('Below 4');
  });

  it('answers null for an error it does not know', () => {
    expect(errors.describe({ somethingElse: true })).toBeNull();
  });
});
