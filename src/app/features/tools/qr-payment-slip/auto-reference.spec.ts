import { describe, expect, it } from 'vitest';
import { newAutoReference } from './auto-reference';

describe('newAutoReference', () => {
  it('is the moment followed by four digits', () => {
    const reference = newAutoReference(new Date(2026, 0, 5, 7, 8, 9));

    expect(reference).toMatch(/^20260105070809\d{4}$/);
  });
});
