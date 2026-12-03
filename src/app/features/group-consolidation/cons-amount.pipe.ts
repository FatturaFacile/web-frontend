import { LOCALE_ID, inject, Pipe, PipeTransform } from '@angular/core';
import { num } from './group-consolidation.util';

/** Formats an API decimal string for display; null and empty values show nothing. */
@Pipe({ name: 'consAmount' })
export class ConsAmountPipe implements PipeTransform {
  private readonly locale = inject(LOCALE_ID);

  transform(value: string | number | null | undefined, digits = 2): string {
    if (value === null || value === undefined || value === '') {
      return '';
    }

    return new Intl.NumberFormat(this.locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(num(value));
  }
}
