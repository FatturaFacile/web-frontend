import { inject, Pipe, PipeTransform } from '@angular/core';
import { I18nService, resolveLocale } from '@core/i18n';

/**
 * Formats a POS amount for display: a `number` is a number of cents, a `string` is a decimal ("12.50").
 * Display only, never used for arithmetic.
 */
@Pipe({ name: 'posMoney', pure: false })
export class PosMoneyPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(
    value: number | string | null | undefined,
    currency: string | null | undefined = 'EUR',
  ): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }
    const amount = typeof value === 'number' ? value / 100 : Number(value);
    if (Number.isNaN(amount)) {
      return '';
    }
    const code = currency || 'EUR';
    return new Intl.NumberFormat(resolveLocale(this.i18n.currentLanguage(), code), {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }
}
