import { formatDate } from '@angular/common';
import { inject, Pipe, PipeTransform } from '@angular/core';
import { formatRegionalDate, I18nService, isSupportedLocale, resolveLocale } from '@core/i18n';

/** Pseudo-format: the numeric date of the active (or explicitly given) regional locale, honouring the tenant override. */
const REGIONAL_FORMAT = 'regional';

type DateInput = Date | string | number | null | undefined;

const PRESETS: Readonly<Record<string, Intl.DateTimeFormatOptions>> = {
  short: { dateStyle: 'short', timeStyle: 'short' },
  medium: { dateStyle: 'medium', timeStyle: 'medium' },
  long: { dateStyle: 'long', timeStyle: 'long' },
  shortDate: { dateStyle: 'short' },
  mediumDate: { dateStyle: 'medium' },
  shortTime: { timeStyle: 'short' },
  dateTime: { dateStyle: 'medium', timeStyle: 'short' },
};

/**
 * Locale-aware date formatting that follows the runtime language. Presets use `Intl`;
 * any other `format` is treated as an Angular date pattern (e.g. `dd.MM.yyyy`).
 */
@Pipe({
  name: 'appDate',
  pure: false,
})
export class DateFormatPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: DateInput, format = 'mediumDate', locale?: string): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }

    const date = value instanceof Date ? value : new Date(value);
    if (isNaN(date.getTime())) {
      return '';
    }

    if (format === REGIONAL_FORMAT) {
      // 31.12.2026 (CH), 31/12/2026 (IT), 2026-12-31 (en): an explicit locale (a document's frozen one) wins over the user's.
      const target = isSupportedLocale(locale) ? locale : this.i18n.locale();
      return formatRegionalDate(date, target, locale ? undefined : (this.i18n.formatOverrides() ?? undefined));
    }

    const language = this.i18n.currentLanguage();
    const preset = PRESETS[format];
    if (preset) {
      return new Intl.DateTimeFormat(locale ?? resolveLocale(language), preset).format(date);
    }

    try {
      return formatDate(date, format, locale ?? language);
    } catch {
      return '';
    }
  }
}
