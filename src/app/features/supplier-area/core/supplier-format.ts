import { inject, Injectable } from '@angular/core';
import { I18nService, resolveLocale } from '@core/i18n';

/** Number and date formats of the supplier area, in the language of the page (reads the language signal). */
@Injectable({ providedIn: 'root' })
export class SupplierFormat {
  private readonly i18n = inject(I18nService);

  private locale(currency?: string): string {
    return resolveLocale(this.i18n.currentLanguage(), currency);
  }

  /** `2027-07-01` as a calendar date: the day never shifts with the time zone of the browser. */
  date(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    const parsed = new Date(dateOnly ? `${value}T12:00:00` : value);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat(this.locale(), { dateStyle: 'medium' }).format(parsed);
  }

  dateTime(value: string | null | undefined): string {
    if (!value) {
      return '';
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat(this.locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(parsed);
  }

  /** Quantities and rates: up to `maxFraction` decimals, no trailing zeros. */
  number(value: number | null | undefined, maxFraction = 4): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '';
    }
    return new Intl.NumberFormat(this.locale(), { maximumFractionDigits: maxFraction }).format(value);
  }

  money(value: number | null | undefined, currency: string): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '';
    }
    try {
      return new Intl.NumberFormat(this.locale(currency), { style: 'currency', currency }).format(value);
    } catch {
      return `${this.number(value, 2)} ${currency}`;
    }
  }

  /** A unit price keeps its 4 decimals (the API takes that many). */
  unitPrice(value: number | null | undefined, currency: string): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '';
    }
    try {
      return new Intl.NumberFormat(this.locale(currency), {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      }).format(value);
    } catch {
      return `${this.number(value, 4)} ${currency}`;
    }
  }

  percent(value: number | null | undefined, maxFraction = 2): string {
    return value === null || value === undefined ? '' : `${this.number(value, maxFraction)} %`;
  }

  score(value: number | null | undefined): string {
    return this.number(value, 2);
  }
}
