import { describe, expect, it } from 'vitest';
import { supplierActivityKey } from './supplier-activity-key';

describe('supplierActivityKey', () => {
  it('turns the codes of the API into dictionary keys', () => {
    expect(supplierActivityKey('DOCUMENT_SUBMITTED')).toBe('SUPPLIER_SELF.ACTIVITY.ACTIONS.document_submitted');
    expect(supplierActivityKey('SUPPLIER_ONBOARDING:start-review')).toBe('SUPPLIER_SELF.ACTIVITY.ACTIONS.supplier_onboarding_start_review');
  });
});
