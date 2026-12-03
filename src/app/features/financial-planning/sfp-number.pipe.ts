import { inject, Pipe, PipeTransform } from '@angular/core';
import { formatRegionalNumber, I18nService } from '@core/i18n';

/** Formats a number with the regional separators of the active locale (no currency symbol: the plan states its currency once). */
@Pipe({ name: 'sfpNumber', pure: false })
export class SfpNumberPipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(value: number | null | undefined, digits = 2): string {
    if (value === null || value === undefined || Number.isNaN(value)) {
      return '';
    }

    return formatRegionalNumber(value, this.i18n.locale(), digits, this.i18n.formatOverrides() ?? undefined);
  }
}
