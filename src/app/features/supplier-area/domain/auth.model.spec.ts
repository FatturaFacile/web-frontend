import { describe, expect, it } from 'vitest';
import { portalUser } from '../testing/supplier-area-fixtures';
import { canManageOrgUsers, isMagicLinkToken, isValidLoginCode, normalizeLoginCode } from './auth.model';

describe('auth model', () => {
  it('accepts a 6 digit code, with or without the middle space', () => {
    expect(isValidLoginCode('123456')).toBe(true);
    expect(isValidLoginCode(' 123 456 ')).toBe(true);
    expect(isValidLoginCode('12345')).toBe(false);
    expect(isValidLoginCode('12345a')).toBe(false);
    expect(isValidLoginCode('1234567')).toBe(false);
  });

  it('drops whitespace from the code before it is sent', () => {
    expect(normalizeLoginCode(' 123 456 ')).toBe('123456');
  });

  it('recognises a 64 character hex magic link token', () => {
    expect(isMagicLinkToken('a'.repeat(64))).toBe(true);
    expect(isMagicLinkToken('A1'.repeat(32))).toBe(true);
    expect(isMagicLinkToken('a'.repeat(63))).toBe(false);
    expect(isMagicLinkToken('g'.repeat(64))).toBe(false);
    expect(isMagicLinkToken(null)).toBe(false);
  });

  it('lets only owners and administrators manage the colleagues', () => {
    expect(canManageOrgUsers(portalUser({ orgRole: 'OWNER' }))).toBe(true);
    expect(canManageOrgUsers(portalUser({ orgRole: 'ADMIN' }))).toBe(true);
    expect(canManageOrgUsers(portalUser({ orgRole: 'ACCOUNTING' }))).toBe(false);
    expect(canManageOrgUsers(null)).toBe(false);
  });
});
