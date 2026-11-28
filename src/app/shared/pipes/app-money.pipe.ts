import { inject, Pipe, PipeTransform } from '@angular/core';
import { formatRegionalMoney, I18nService, isSupportedLocale } from '@core/i18n';

/**
 * Formats a monetary amount (decimal string such as "1234.50", as the API sends it) for the regional conventions:
 * `CHF 1'234.50` for it-CH / de-CH / fr-CH (straight apostrophe U+0027), `1.234,50 €` for it-IT, `€1,234.50` for en.
 *
 * Without an explicit `locale` it follows the active user / tenant locale and the tenant's separator overrides; a printed
 * document passes its own frozen locale (the customer's), which then ignores the overrides. Never used for arithmetic.
 */
@Pipe({
  name: 'appMoney',
  pure: false,
})
export class AppMoneyPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(
    value: string | number | null | undefined,
    currencyCode: string | null | undefined = 'EUR',
    locale?: string | null,
  ): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }

    const explicit = isSupportedLocale(locale) ? locale : null;
    const target = explicit ?? this.i18n.locale();
    const overrides = explicit ? undefined : (this.i18n.formatOverrides() ?? undefined);
    return formatRegionalMoney(value, currencyCode || 'EUR', target, overrides);
  }
}
