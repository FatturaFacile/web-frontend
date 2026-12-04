import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MfcParetoEntry } from '@core';
import { TranslatePipe } from '@shared';
import { paretoGeometry } from './manufacturing-costing.util';

const WIDTH = 880;
const HEIGHT = 380;
const LABEL_BASELINE = HEIGHT - 60;

/**
 * Pareto chart of the variance by a dimension: bars sorted by absolute amount (left axis) and the cumulative percentage line (right axis). A bar can
 * be picked to read its figures. SVG, no chart library.
 */
@Component({
  selector: 'app-mfc-pareto-chart',
  imports: [DecimalPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure class="mfc-chart" data-testid="mfc-pareto">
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
        @for (tick of geometry().percentTicks; track tick.value) {
          <text
            class="axis"
            text-anchor="start"
            [attr.x]="geometry().plotRight + 8"
            [attr.y]="tick.y + 4"
          >
            {{ tick.value }}%
          </text>
        }
        @for (bar of geometry().bars; track bar.key) {
          <g
            class="pick"
            tabindex="0"
            role="button"
            [attr.data-testid]="'mfc-pareto-bar-' + bar.key"
            [attr.data-tone]="bar.tone"
            [class.selected]="bar.key === selectedKey()"
            (click)="picked.emit(bar.key)"
            (keydown.enter)="picked.emit(bar.key)"
          >
            <title>
              {{ bar.label }}: {{ bar.value | number: '1.2-2' }} ({{ bar.cumulativePercentage }}%)
            </title>
            <rect
              [class]="'bar ' + bar.tone"
              [attr.x]="bar.x"
              [attr.y]="bar.y"
              [attr.width]="bar.width"
              [attr.height]="bar.height"
              rx="2"
            />
            <text
              class="axis"
              text-anchor="end"
              [attr.x]="bar.pointX"
              [attr.y]="labelBaseline"
              [attr.transform]="'rotate(-35 ' + bar.pointX + ' ' + labelBaseline + ')'"
            >
              @if (translateLabels()) {
                {{ 'manufacturing.costing.variance.' + bar.key | translate }}
              } @else {
                {{ bar.label }}
              }
            </text>
          </g>
        }
        <polyline class="line" [attr.points]="geometry().linePoints" />
        @for (bar of geometry().bars; track bar.key) {
          <circle class="dot" r="3.5" [attr.cx]="bar.pointX" [attr.cy]="bar.pointY" />
        }
      </svg>
      <figcaption class="legend">
        <span class="swatch unfavorable"></span
        >{{ 'manufacturing.costing.chart.unfavorable' | translate }}
        <span class="swatch favorable"></span
        >{{ 'manufacturing.costing.chart.favorable' | translate }}
        <span class="swatch line-swatch"></span
        >{{ 'manufacturing.costing.chart.cumulative' | translate }}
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
      .axis {
        font-size: 11px;
        fill: rgba(0, 0, 0, 0.55);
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
      .pick {
        cursor: pointer;
        outline: none;
      }
      .pick.selected .bar,
      .pick:focus-visible .bar {
        stroke: #1677ff;
        stroke-width: 2;
      }
      .line {
        fill: none;
        stroke: #faad14;
        stroke-width: 2;
      }
      .dot {
        fill: #faad14;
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
      .line-swatch {
        background: #faad14;
      }
    `,
  ],
})
export class MfcParetoChartComponent {
  readonly entries = input.required<readonly MfcParetoEntry[]>();
  readonly label = input<string>('');
  /** The entries of the cause dimension are variance columns: their labels are translated. */
  readonly translateLabels = input<boolean>(false);
  readonly selectedKey = input<string | null>(null);
  readonly picked = output<string>();

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly labelBaseline = LABEL_BASELINE;
  protected readonly geometry = computed(() => paretoGeometry(this.entries(), WIDTH, HEIGHT));
}
