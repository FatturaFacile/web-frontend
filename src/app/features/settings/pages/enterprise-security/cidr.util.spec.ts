import { describe, expect, it } from 'vitest';
import { invalidCidrs, isValidCidr } from './cidr.util';

describe('isValidCidr', () => {
  it.each(['203.0.113.5', '203.0.113.0/24', '0.0.0.0/0', '10.0.0.0/8', '255.255.255.255/32'])('accepts the IPv4 %s', (value) => {
    expect(isValidCidr(value)).toBe(true);
  });

  it.each(['2001:db8::/32', '::1', '::/0', 'fe80::1/128', '2001:0db8:0000:0000:0000:0000:0000:0001', '::ffff:203.0.113.5'])('accepts the IPv6 %s', (value) => {
    expect(isValidCidr(value)).toBe(true);
  });

  it.each(['', ' ', 'abc', '256.0.0.1', '1.2.3', '1.2.3.4.5', '1.2.3.4/33', '1.2.3.4/', '1.2.3.4/-1', '1.2.3.4/24/8', '01.2.3.4', '2001:db8::/129', '2001:::1', '1::2::3', '12345::1', 'g::1', '1:2:3:4:5:6:7'])('rejects %j', (value) => {
    expect(isValidCidr(value)).toBe(false);
  });

  it('ignores surrounding blanks', () => {
    expect(isValidCidr(' 203.0.113.0/24 ')).toBe(true);
  });
});

describe('invalidCidrs', () => {
  it('lists only the entries that are not networks', () => {
    expect(invalidCidrs(['203.0.113.0/24', 'nope', '::1', '1.2.3.4/40'])).toEqual(['nope', '1.2.3.4/40']);
  });
});
