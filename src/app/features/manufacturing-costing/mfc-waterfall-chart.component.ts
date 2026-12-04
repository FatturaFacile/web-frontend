import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared';
import { waterfallGeometry, waterfallLabelKey } from './manufacturing-costing.util';

const WIDTH = 880;
const HEIGHT = 360;
const LABEL_BASELINE = HEIGHT - 52;

/**
 * Waterfall of a cost bridge: the standard cost, one step per variance and the actual cost (SVG, no chart library). A step above zero costs more than
 * the standard (unfavorable, red), one below zero costs less (favorable, green).
 */
@Component({
  selector: 'app-mfc-waterfall-chart',
  imports: [DecimalPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="mfc-chart" data-testid="mfc-waterfall">
      <svg
        role="img"
        [attr.aria-label]="label()"
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        preserveAspectRatio="xMidYMid meet"
      >
        @for (tick of geometry().ticks; track tick.value) {
          <line
            class="grid"
            [attr.x1]="geometry().plotLeft"
            [attr.x2]="geometry().plotRight"
            [attr.y1]="tick.y"
            [attr.y2]="tick.y"
          />
          <text
            class="axis"
            text-anchor="end"
            [attr.x]="geometry().plotLeft - 8"
            [attr.y]="tick.y + 4"
          >
            {{ tick.value | number: '1.0-0' }}
          </text>
        }
        <line
          class="zero"
          [attr.x1]="geometry().plotLeft"
          [attr.x2]="geometry().plotRight"
          [attr.y1]="geometry().zeroY"
          [attr.y2]="geometry().zeroY"
        />
        @for (bar of geometry().bars; track bar.key) {
          <g [attr.data-testid]="'mfc-wf-' + bar.key" [attr.data-tone]="bar.tone">
            <title>{{ labelKey(bar.key) | translate }}: {{ bar.value | number: '1.2-2' }}</title>
            <rect
              [class]="'bar ' + bar.tone"
              [attr.x]="bar.x"
              [attr.y]="bar.y"
              [attr.width]="bar.width"
              [attr.height]="bar.height"
              rx="2"
            />
            <text class="value" text-anchor="middle" [attr.x]="bar.cx" [attr.y]="bar.y - 6">
              {{ bar.value | number: '1.0-0' }}
            </text>
            <text
              class="axis"
              text-anchor="end"
              [attr.x]="bar.cx"
              [attr.y]="labelBaseline"
              [attr.transform]="'rotate(-35 ' + bar.cx + ' ' + labelBaseline + ')'"
            >
              {{ labelKey(bar.key) | translate }}
            </text>
          </g>
        }
      </svg>
      <figcaption class="legend">
        <span class="swatch total"></span>{{ 'manufacturing.costing.chart.total' | translate }}
        <span class="swatch favorable"></span
        >{{ 'manufacturing.costing.chart.favorable' | translate }}
        <span class="swatch unfavorable"></span
        >{{ 'manufacturing.costing.chart.unfavorable' | translate }}
      </figcaption>
    </figure>
  `,
  styles: [
    `
      .mfc-chart {
        margin: 0;
        width: 100%;
      }
      svg {
        width: 100%;
        height: auto;
        display: block;
      }
      .grid {
        stroke: rgba(0, 0, 0, 0.08);
      }
      .zero {
        stroke: rgba(0, 0, 0, 0.45);
      }
      .axis {
        font-size: 11px;
        fill: rgba(0, 0, 0, 0.55);
      }
      .value {
        font-size: 11px;
        font-weight: 600;
        fill: rgba(0, 0, 0, 0.75);
      }
      .bar.total,
      .swatch.total {
        fill: #1677ff;
        background: #1677ff;
      }
      .bar.favorable,
      .swatch.favorable {
        fill: #389e0d;
        background: #389e0d;
      }
      .bar.unfavorable,
      .swatch.unfavorable {
        fill: #cf1322;
        background: #cf1322;
      }
      .bar.neutral {
        fill: #8c8c8c;
      }
      .legend {
        display: flex;
        gap: 16px;
        align-items: center;
        font-size: 12px;
        margin-top: 4px;
      }
      .swatch {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 2px;
        margin-right: 4px;
      }
    `,
  ],
})
export class MfcWaterfallChartComponent {
  readonly steps =
    input.required<readonly { key: string; type: 'total' | 'delta'; value: number }[]>();
  readonly label = input<string>('');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly labelBaseline = LABEL_BASELINE;
  protected readonly geometry = computed(() => waterfallGeometry(this.steps(), WIDTH, HEIGHT));

  protected labelKey(key: string): string {
    return waterfallLabelKey(key);
  }
}
