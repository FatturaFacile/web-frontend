import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { i18nStub } from '../testing/supplier-area-fixtures';
import { SupplierFormat } from './supplier-format';

describe('SupplierFormat', () => {
  let format: SupplierFormat;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [{ provide: I18nService, useValue: i18nStub() }] });
    format = TestBed.inject(SupplierFormat);
  });

  it('returns an empty text for missing or invalid values', () => {
    expect(format.date(null)).toBe('');
    expect(format.date('not a date')).toBe('');
    expect(format.dateTime(undefined)).toBe('');
    expect(format.number(null)).toBe('');
    expect(format.money(undefined, 'EUR')).toBe('');
    expect(format.unitPrice(NaN, 'EUR')).toBe('');
    expect(format.percent(null)).toBe('');
  });

  it('shows a calendar date without shifting the day', () => {
    expect(format.date('2027-07-01')).toContain('1');
    expect(format.date('2027-07-01')).toContain('2027');
  });

  it('formats numbers, money and unit prices with the decimals the API takes', () => {
    expect(format.number(1.5, 2)).toMatch(/^1[.,]5$/);
    expect(format.score(87.456)).toMatch(/^87[.,]46$/);
    expect(format.money(1234.5, 'EUR')).toMatch(/1\D?234[.,]50/);
    expect(format.unitPrice(2.5, 'CHF')).toMatch(/2[.,]50/);
    expect(format.unitPrice(2.1234, 'CHF')).toMatch(/2[.,]1234/);
    expect(format.percent(12.5)).toMatch(/^12[.,]5 %$/);
  });

  it('falls back to a plain amount for an unknown currency code', () => {
    expect(format.money(5, 'not-a-currency')).toContain('5');
  });
});
