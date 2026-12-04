import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { I18nService } from '@core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EXPIRY_COLORS, expiryInfo, expiryLabel } from './employee-360.utils';

/** Tag of a date that runs out (permit, certificate, contract end): the colour follows the 60/30/7 day alerts. */
@Component({
  selector: 'app-expiry-tag',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTagModule],
  template: `<nz-tag [nzColor]="color()" data-testid="expiry-tag">{{ label() }}</nz-tag>`,
})
export class ExpiryTagComponent {
  private readonly i18n = inject(I18nService);

  /** `YYYY-MM-DD`; without a date the tag says there is no expiry. */
  readonly date = input<string | null | undefined>(null);
  /** Reference day, today by default (inputs let the specs pin it). */
  readonly today = input<Date>(new Date());

  private readonly info = computed(() => expiryInfo(this.date(), this.today()));
  protected readonly color = computed(() => EXPIRY_COLORS[this.info().level]);
  protected readonly label = computed(() => {
    const { key, params } = expiryLabel(this.info());

    return this.i18n.translate(key, params);
  });
}
