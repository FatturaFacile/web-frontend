import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SUPPLIER_TEST_BASE, TEST_API_BASE_URL, useTestApiBase } from '../testing/supplier-area-fixtures';
import { safeReturnUrl, supplierApiBase, supplierApiPath } from './supplier-area.config';

describe('supplier area config', () => {
  let restore: () => void;

  beforeEach(() => {
    restore = useTestApiBase();
  });

  afterEach(() => restore());

  it('builds the API base from the environment', () => {
    expect(supplierApiBase()).toBe(SUPPLIER_TEST_BASE);
  });

  describe('supplierApiPath', () => {
    it('returns the path below the supplier prefix, without the query string', () => {
      expect(supplierApiPath(`${SUPPLIER_TEST_BASE}/dossier?x=1`)).toBe('/dossier');
      expect(supplierApiPath(`${SUPPLIER_TEST_BASE}/auth/verify`)).toBe('/auth/verify');
    });

    it('rejects every other URL', () => {
      expect(supplierApiPath(`${TEST_API_BASE_URL}/customers`)).toBeNull();
      expect(supplierApiPath('https://evil.test/supplier-self-service/dossier')).toBeNull();
      expect(supplierApiPath(`${SUPPLIER_TEST_BASE}evil/dossier`)).toBeNull();
    });

    it('rejects path traversal', () => {
      expect(supplierApiPath(`${SUPPLIER_TEST_BASE}/../customers`)).toBeNull();
    });
  });

  describe('safeReturnUrl', () => {
    it('keeps a page of the supplier area', () => {
      expect(safeReturnUrl('/supplier-area/orders/42')).toBe('/supplier-area/orders/42');
    });

    it.each([
      null,
      undefined,
      '',
      '/dashboard',
      '//evil.test/supplier-area/x',
      '/supplier-area/..\\evil',
      'https://evil.test/supplier-area/x',
      '/supplier-area/login',
      '/supplier-area/login?token=abc',
      '/supplier-area/?next=http://evil.test',
    ])('refuses %s', (candidate) => {
      expect(safeReturnUrl(candidate)).toBeNull();
    });
  });
});
