import { describe, expect, it } from 'vitest';
import { canAccessModule } from './permissions';

describe('manufacturing costing permissions (Mod 067)', () => {
  it('lets finance and operations managers write, and production read only', () => {
    expect(canAccessModule('manufacturing_costing', 'write', ['accountant'])).toBe(true);
    expect(canAccessModule('manufacturing_costing', 'write', ['operations_manager'])).toBe(true);
    expect(canAccessModule('manufacturing_costing', 'read', ['production'])).toBe(true);
    expect(canAccessModule('manufacturing_costing', 'write', ['production'])).toBe(false);
    expect(canAccessModule('manufacturing_costing', 'read', ['sales'])).toBe(false);
  });

  it('keeps freezing and settling to owners, administrators and accountants', () => {
    for (const module of ['manufacturing_costing_freeze', 'manufacturing_costing_settle']) {
      expect(canAccessModule(module, 'write', ['owner'])).toBe(true);
      expect(canAccessModule(module, 'write', ['admin'])).toBe(true);
      expect(canAccessModule(module, 'write', ['accountant'])).toBe(true);
      expect(canAccessModule(module, 'write', ['operations_manager'])).toBe(false);
      expect(canAccessModule(module, 'write', ['accountant_readonly'])).toBe(false);
    }
  });

  it('grants freezing or settling to a member holding the matching permission', () => {
    expect(
      canAccessModule(
        'manufacturing_costing_freeze',
        'write',
        ['operations_manager'],
        ['manufacturing.costing.freeze'],
      ),
    ).toBe(true);
    expect(
      canAccessModule(
        'manufacturing_costing_settle',
        'write',
        ['operations_manager'],
        ['manufacturing.costing.freeze'],
      ),
    ).toBe(false);
    expect(
      canAccessModule(
        'manufacturing_costing_settle',
        'write',
        ['operations_manager'],
        ['manufacturing.costing.settle'],
      ),
    ).toBe(true);
    expect(
      canAccessModule(
        'manufacturing_costing',
        'write',
        ['production'],
        ['manufacturing.costing.manage'],
      ),
    ).toBe(true);
  });
});
