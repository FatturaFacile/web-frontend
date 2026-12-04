import { describe, expect, it } from 'vitest';
import { lookupPayloadOf, UID_PATTERN } from './ebill-lookup.component';

describe('lookupPayloadOf', () => {
  it('needs a biller and a value', () => {
    expect(lookupPayloadOf('email', 'a@b.ch', '')).toBeNull();
    expect(lookupPayloadOf('email', '  ', 'b-1')).toBeNull();
  });

  it('asks by customer', () => {
    expect(lookupPayloadOf('customer', 'cu-1', 'b-1')).toEqual({ biller_profile_id: 'b-1', customer_id: 'cu-1' });
  });

  it('asks by e-mail only when it looks like one', () => {
    expect(lookupPayloadOf('email', 'info@beispiel.ch', 'b-1')).toEqual({
      biller_profile_id: 'b-1',
      email: 'info@beispiel.ch',
    });
    expect(lookupPayloadOf('email', 'not-an-email', 'b-1')).toBeNull();
  });

  it('asks by UID in the printed form and upper-cases it', () => {
    expect(lookupPayloadOf('uid', 'che-123.456.789', 'b-1')).toEqual({
      biller_profile_id: 'b-1',
      uid: 'CHE-123.456.789',
    });
    expect(lookupPayloadOf('uid', '123456789', 'b-1')).toBeNull();
    expect(UID_PATTERN.test('CHE-123.456.789')).toBe(true);
  });

  it('asks by eBill account id', () => {
    expect(lookupPayloadOf('ebill_account_id', '41101000001234567', 'b-1')).toEqual({
      biller_profile_id: 'b-1',
      ebill_account_id: '41101000001234567',
    });
  });
});
