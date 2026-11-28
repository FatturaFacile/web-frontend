import { I18nService } from './i18n.service';

/**
 * Value of the `LOCALE_ID` token that follows the active locale. Angular's pipes (DatePipe, DecimalPipe, ...) read the
 * token once and use it as a string, so a `String` subclass whose value is computed on every read keeps them in step
 * with a runtime language switch without reloading the page.
 */
export class DynamicLocaleId extends String {
  constructor(private readonly i18n: I18nService) {
    super();
  }

  override toString(): string {
    return this.i18n.locale();
  }

  override valueOf(): string {
    return this.i18n.locale();
  }

  override toLowerCase(): string {
    return this.toString().toLowerCase();
  }
}
