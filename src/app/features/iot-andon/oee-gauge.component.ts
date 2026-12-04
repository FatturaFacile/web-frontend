import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { arcDash, clampPct, gaugeColor } from './iot-andon.util';

/** Radial gauge of an OEE figure (0-100 %): a 270° style arc drawn with an SVG circle dash. */
@Component({
  selector: 'app-oee-gauge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 100 100"
      role="img"
      [attr.aria-label]="label() + ' ' + percent().toFixed(0) + '%'"
    >
      <circle cx="50" cy="50" r="40" fill="none" stroke="#434343" stroke-width="10" opacity="0.25" />
      <circle
        cx="50"
        cy="50"
        r="40"
        fill="none"
        [attr.stroke]="color()"
        stroke-width="10"
        stroke-linecap="round"
        transform="rotate(-90 50 50)"
        [attr.stroke-dasharray]="dash().length + ' ' + dash().gap"
        data-test="gauge-arc"
      />
      <text x="50" y="55" text-anchor="middle" font-size="20" font-weight="700" fill="currentColor">
        {{ percent().toFixed(0) }}%
      </text>
    </svg>
    <div class="caption">{{ label() }}</div>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex-direction: column;
      align-items: center;
    }
    .caption {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
    }
  `,
})
export class OeeGaugeComponent {
  readonly value = input<number | null>(0);
  readonly label = input<string>('');
  readonly size = input<number>(96);

  protected readonly percent = computed(() => clampPct(this.value()));
  protected readonly color = computed(() => gaugeColor(this.percent()));
  protected readonly dash = computed(() => arcDash(this.percent(), 40));
}
