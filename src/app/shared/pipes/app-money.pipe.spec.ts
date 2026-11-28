import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService, RegionalFormatOverrides, SupportedLocale } from '@core/i18n';
import { AppMoneyPipe } from './app-money.pipe';
import { DateFormatPipe } from './date-format.pipe';

const STRAIGHT_APOSTROPHE = String.fromCharCode(0x27);

describe('regional pipes', () => {
  const locale = signal<SupportedLocale>('de-CH');
  const overrides = signal<RegionalFormatOverrides | null>(null);
  let money: AppMoneyPipe;
  let date: DateFormatPipe;

  beforeEach(() => {
    locale.set('de-CH');
    overrides.set(null);
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: { locale, formatOverrides: overrides, currentLanguage: signal('de') } }],
    });
    money = TestBed.runInInjectionContext(() => new AppMoneyPipe());
    date = TestBed.runInInjectionContext(() => new DateFormatPipe());
  });

  describe('appMoney', () => {
    it.each([
      ['it-CH', 'CHF', 'CHF 1\'234.50'],
      ['de-CH', 'CHF', 'CHF 1\'234.50'],
      ['fr-CH', 'CHF', 'CHF 1\'234.50'],
      ['it-IT', 'EUR', '1.234,50 €'],
      ['en', 'CHF', 'CHF 1,234.50'],
      ['en', 'EUR', '€1,234.50'],
    ] as const)('formats "1234.50" for %s in %s', (code, currency, expected) => {
      locale.set(code);
      expect(money.transform('1234.50', currency)).toBe(expected);
    });

    it('groups Swiss amounts with a straight apostrophe (U+0027), never the typographic one', () => {
      const formatted = money.transform('1234567.8', 'CHF');
      expect(formatted).toBe(`CHF 1${STRAIGHT_APOSTROPHE}234${STRAIGHT_APOSTROPHE}567.80`);
      expect(formatted).not.toContain(String.fromCharCode(0x2019));
    });

    it('uses an explicit document locale instead of the user locale and ignores the tenant overrides', () => {
      locale.set('en');
      overrides.set({ decimalSeparator: ',', thousandsSeparator: ' ' });

      expect(money.transform('1234.5', 'CHF', 'de-CH')).toBe(`CHF 1${STRAIGHT_APOSTROPHE}234.50`);
      expect(money.transform('1234.5', 'EUR', 'it-IT')).toBe('1.234,50 €');
    });

    it('applies the tenant separator overrides to the active locale', () => {
      overrides.set({ decimalSeparator: ',', thousandsSeparator: '.' });
      expect(money.transform('1234.5', 'CHF')).toBe('CHF 1.234,50');
    });

    it('follows a runtime locale change on the same pipe instance', () => {
      expect(money.transform('1234.5', 'EUR')).toBe(`EUR 1${STRAIGHT_APOSTROPHE}234.50`);
      locale.set('it-IT');
      expect(money.transform('1234.5', 'EUR')).toBe('1.234,50 €');
    });

    it('formats negative amounts and returns an empty string for empty or invalid input', () => {
      expect(money.transform('-1234.5', 'CHF')).toBe(`CHF -1${STRAIGHT_APOSTROPHE}234.50`);
      expect(money.transform(null)).toBe('');
      expect(money.transform('')).toBe('');
      expect(money.transform('abc')).toBe('');
    });
  });

  describe('appDate (regional format)', () => {
    const day = new Date(2026, 11, 31);

    it.each([
      ['it-CH', '31.12.2026'],
      ['de-CH', '31.12.2026'],
      ['fr-CH', '31.12.2026'],
      ['it-IT', '31/12/2026'],
      ['en', '2026-12-31'],
    ] as const)('formats 31 December 2026 for %s', (code, expected) => {
      locale.set(code);
      expect(date.transform(day, 'regional')).toBe(expected);
    });

    it('uses an explicit document locale over the user locale', () => {
      locale.set('en');
      expect(date.transform(day, 'regional', 'it-IT')).toBe('31/12/2026');
      expect(date.transform(day, 'regional', 'de-CH')).toBe('31.12.2026');
    });

    it('applies the tenant date format override to the active locale only', () => {
      overrides.set({ dateFormat: 'yyyy-MM-dd' });
      locale.set('de-CH');
      expect(date.transform(day, 'regional')).toBe('2026-12-31');
      expect(date.transform(day, 'regional', 'it-IT')).toBe('31/12/2026');
    });

    it('returns an empty string for empty or invalid dates', () => {
      expect(date.transform(null, 'regional')).toBe('');
      expect(date.transform('not a date', 'regional')).toBe('');
    });
  });
});
