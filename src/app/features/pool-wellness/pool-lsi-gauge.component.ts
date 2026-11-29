import { Component, computed, inject, input } from '@angular/core';
import { PwLsi, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import {
  balanceStateIcon,
  formatReading,
  gaugeArc,
  gaugePoint,
  LSI_GAUGE_MAX,
  LSI_GAUGE_MIN,
  lsiBands,
  lsiNeedleAngle,
} from './pool-wellness.util';

/**
 * Langelier saturation index as a half circle gauge: corrosive on the left, balanced in the middle, scale forming on the right.
 * The state is also written out with an icon, so the reading never depends on the colour of the band.
 */
@Component({
  selector: 'app-pool-lsi-gauge',
  imports: [TranslatePipe],
  styleUrl: './pool-wellness.scss',
  template: `
    <div class="lsi-gauge" data-test="lsi-gauge">
      @if (hasValue()) {
        <svg class="lsi-svg" viewBox="0 0 200 124" role="img" [attr.aria-label]="ariaLabel()">
          <path
            class="lsi-band-corrosive"
            fill="none"
            stroke-width="14"
            [attr.d]="arcs().corrosive"
          />
          <path
            class="lsi-band-balanced"
            fill="none"
            stroke-width="14"
            [attr.d]="arcs().balanced"
          />
          <path class="lsi-band-scale" fill="none" stroke-width="14" [attr.d]="arcs().scale" />
          <text
            class="lsi-tick"
            [attr.x]="ticks.left.x"
            [attr.y]="ticks.left.y"
            text-anchor="middle"
          >
            {{ minLabel }}
          </text>
          <text class="lsi-tick" [attr.x]="ticks.mid.x" [attr.y]="ticks.mid.y" text-anchor="middle">
            0
          </text>
          <text
            class="lsi-tick"
            [attr.x]="ticks.right.x"
            [attr.y]="ticks.right.y"
            text-anchor="middle"
          >
            {{ maxLabel }}
          </text>
          <line
            class="lsi-needle"
            data-test="lsi-needle"
            x1="100"
            y1="100"
            x2="100"
            y2="32"
            [style.transform]="'rotate(' + angle() + 'deg)'"
          />
          <circle class="lsi-hub" cx="100" cy="100" r="6" />
        </svg>
        <div class="lsi-value" data-test="lsi-value">{{ valueText() }}</div>
        @if (lsi()?.state; as state) {
          <div class="lsi-state" data-test="lsi-state">
            <i [class]="icon()" aria-hidden="true"></i>
            <span>{{ 'POOL.V.' + state | translate }}</span>
          </div>
        }
      } @else {
        <p class="hint" data-test="lsi-unavailable">{{ 'POOL.UI.lsi.unavailable' | translate }}</p>
      }
    </div>
  `,
})
export class PoolLsiGaugeComponent {
  private readonly i18n = inject(TranslateService);

  readonly lsi = input<PwLsi | null>(null);

  protected readonly minLabel = `${LSI_GAUGE_MIN}`;
  protected readonly maxLabel = `+${LSI_GAUGE_MAX}`;
  protected readonly ticks = {
    left: { ...gaugePoint(-90, 96), y: 118 },
    mid: { ...gaugePoint(0, 96), x: 100 },
    right: { ...gaugePoint(90, 96), y: 118 },
  };

  protected readonly hasValue = computed(() => (this.lsi()?.value ?? null) !== null);
  protected readonly angle = computed(() => lsiNeedleAngle(this.lsi()?.value ?? null) ?? 0);
  protected readonly valueText = computed(() => formatReading(this.lsi()?.value ?? null, 2));
  protected readonly icon = computed(() => balanceStateIcon(this.lsi()?.state ?? null));
  protected readonly arcs = computed(() => {
    const bands = lsiBands();
    return {
      corrosive: gaugeArc(0, bands.corrosive),
      balanced: gaugeArc(bands.corrosive, bands.corrosive + bands.balanced),
      scale: gaugeArc(bands.corrosive + bands.balanced, 100),
    };
  });
  protected readonly ariaLabel = computed(() => {
    const state = this.lsi()?.state ?? null;
    return this.i18n.translate('POOL.UI.lsi.ariaLabel', {
      value: this.valueText(),
      state: state === null ? '' : this.i18n.translate(`POOL.V.${state}`),
    });
  });
}
