import { inject, Injectable } from '@angular/core';
import { AbstractControl, ValidationErrors } from '@angular/forms';
import { SupplierTranslator } from './supplier-translator.service';

/** Validation error code of a control -> key of the API dictionary. */
const ERROR_KEYS: Readonly<Record<string, string>> = {
  required: 'SUPPLIER_AREA.VALIDATION.REQUIRED',
  email: 'SUPPLIER_AREA.VALIDATION.EMAIL',
  loginCode: 'SUPPLIER_AREA.VALIDATION.CODE',
  consentRequired: 'SELF_BILLING.VALIDATION.ACCEPT_REQUIRED',
  fileType: 'SUPPLIER_AREA.VALIDATION.FILE_TYPE',
  fileSize: 'SUPPLIER_AREA.VALIDATION.FILE_SIZE',
  dateFormat: 'SUPPLIER_ORDERS.VALIDATION.DATE_FORMAT',
  datePast: 'SUPPLIER_ORDERS.VALIDATION.DATE_NOT_PAST',
  expiryBeforeIssue: 'SUPPLIER_AREA.VALIDATION.EXPIRY_BEFORE_ISSUE',
  arrivalBeforeShip: 'SUPPLIER_ORDERS.VALIDATION.ARRIVAL_AFTER_SHIP',
  expiryBeforeProduction: 'SUPPLIER_ORDERS.ERROR.ASN_EXPIRY_BEFORE_PRODUCTION',
  expiryInPast: 'SUPPLIER_ORDERS.ERROR.ASN_EXPIRY_IN_PAST',
  quantityPositive: 'SUPPLIER_ORDERS.VALIDATION.QUANTITY_POSITIVE',
  quantityDecimals: 'SUPPLIER_ORDERS.VALIDATION.QUANTITY_DECIMALS',
  quantityBelowReceived: 'SUPPLIER_AREA.VALIDATION.QUANTITY_BELOW_RECEIVED',
  quantityExceedsOpen: 'SUPPLIER_ORDERS.ERROR.ASN_QUANTITY_EXCEEDS_OPEN',
  unitQuantityExceeds: 'SUPPLIER_ORDERS.ERROR.ASN_UNIT_QUANTITY_EXCEEDS_LINE',
  unitLineUnknown: 'SUPPLIER_AREA.VALIDATION.UNIT_LINE',
  priceNegative: 'SUPPLIER_ORDERS.VALIDATION.PRICE_NOT_NEGATIVE',
  priceDecimals: 'SUPPLIER_ORDERS.VALIDATION.PRICE_DECIMALS',
  weightDecimals: 'SUPPLIER_AREA.VALIDATION.WEIGHT',
  sscc: 'SUPPLIER_ORDERS.ERROR.ASN_SSCC_INVALID',
  ssccDuplicate: 'SUPPLIER_ORDERS.ERROR.ASN_SSCC_DUPLICATE',
  lotRequired: 'SUPPLIER_ORDERS.ERROR.ASN_LOT_REQUIRED',
  expiryRequired: 'SUPPLIER_ORDERS.ERROR.ASN_EXPIRY_REQUIRED',
  reasonRequired: 'SELF_BILLING.VALIDATION.REASON_REQUIRED',
  noChanges: 'SUPPLIER_ORDERS.VALIDATION.NO_CHANGES',
  linesRequired: 'SUPPLIER_ORDERS.VALIDATION.LINES_REQUIRED',
};

/** The message under a form field: validation of the page first, then what the server said about the field. */
@Injectable({ providedIn: 'root' })
export class SupplierFormErrors {
  private readonly translator = inject(SupplierTranslator);

  /** Text of the first error of a control that was touched (or got an error from the server), else null. */
  of(control: AbstractControl | null | undefined): string | null {
    if (!control || !control.errors || (!control.touched && !control.dirty)) {
      return null;
    }
    return this.describe(control.errors, control.value);
  }

  /** The same without waiting for the control to be touched (errors of a whole form, shown after a submit). */
  describe(errors: ValidationErrors, value?: unknown): string | null {
    const server = errors['serverError'];
    if (typeof server === 'string') {
      return server;
    }
    for (const code of Object.keys(errors)) {
      const key = ERROR_KEYS[code];
      if (key) {
        const detail = errors[code];
        const params = typeof detail === 'object' && detail !== null ? (detail as Record<string, string | number>) : {};
        return this.translator.t(key, { sscc: typeof value === 'string' ? value : '', ...params });
      }
    }
    return null;
  }
}
