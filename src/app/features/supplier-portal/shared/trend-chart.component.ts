import { Component, computed, input } from '@angular/core';
import { TrendPoint } from '@domain/supplier-portal/vendor-rating.models';
import { TIER_HEX } from './sp-labels';

const WIDTH = 640;
const HEIGHT = 220;
const PAD_LEFT = 36;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;

export interface ChartDot {
  x: number;
  y: number;
  color: string;
  label: string;
  snapshotId: string;
}

/** Coordinates of the rated points of a trend, oldest first, on a 0-100 scale. */
export function trendDots(points: readonly TrendPoint[]): ChartDot[] {
  const rated = points.filter((point): point is TrendPoint & { totalScore: number } => point.totalScore !== null);
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;
  return rated.map((point, index) => ({
    x: PAD_LEFT + (rated.length === 1 ? innerWidth / 2 : (index / (rated.length - 1)) * innerWidth),
    y: PAD_TOP + (1 - Math.min(100, Math.max(0, point.totalScore)) / 100) * innerHeight,
    color: TIER_HEX[point.tier ?? 'UNRATED'],
    label: `${point.periodTo ?? point.computedAt?.slice(0, 10) ?? ''}: ${point.totalScore.toFixed(2)}`,
    snapshotId: point.snapshotId,
  }));
}

/**
 * Line chart of the score of a supplier over its snapshots (0-100), drawn as plain SVG: points are coloured by tier and
 * the optional guides mark the class thresholds. No chart library is needed for a single series.
 */
@Component({
  selector: 'app-sp-trend-chart',
  template: `
    <svg [attr.viewBox]="'0 0 ' + width + ' ' + height" class="chart" role="img" [attr.aria-label]="label()" data-testid="trend-chart">
      @for (tick of ticks; track tick) {
        <line [attr.x1]="padLeft" [attr.x2]="width - padRight" [attr.y1]="yOf(tick)" [attr.y2]="yOf(tick)" class="grid" />
        <text [attr.x]="padLeft - 6" [attr.y]="yOf(tick) + 4" class="axis" text-anchor="end">{{ tick }}</text>
      }
      @for (guide of guides(); track guide.value) {
        <line [attr.x1]="padLeft" [attr.x2]="width - padRight" [attr.y1]="yOf(guide.value)" [attr.y2]="yOf(guide.value)" class="guide" [attr.stroke]="guide.color" />
      }
      @if (path(); as d) {
        <polyline [attr.points]="d" class="line" />
      }
      @for (dot of dots(); track dot.snapshotId) {
        <circle [attr.cx]="dot.x" [attr.cy]="dot.y" r="4" [attr.fill]="dot.color" data-testid="trend-dot">
          <title>{{ dot.label }}</title>
        </circle>
      }
    </svg>
  `,
  styles: `
    .chart {
      width: 100%;
      height: auto;
      max-height: 260px;
    }
    .grid {
      stroke: var(--ant-color-border-secondary, #f0f0f0);
      stroke-width: 1;
    }
    .guide {
      stroke-dasharray: 4 4;
      stroke-width: 1;
      opacity: 0.6;
    }
    .axis {
      font-size: 11px;
      fill: var(--ant-color-text-secondary, #595959);
    }
    .line {
      fill: none;
      stroke: var(--ant-color-primary, #1677ff);
      stroke-width: 2;
    }
  `,
})
export class TrendChartComponent {
  readonly points = input.required<readonly TrendPoint[]>();
  /** Class thresholds drawn as dashed guides (optional). */
  readonly thresholds = input<{ a: number; b: number; c: number } | null>(null);
  /** Accessible description of the chart. */
  readonly label = input<string>('');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;
  protected readonly padLeft = PAD_LEFT;
  protected readonly padRight = PAD_RIGHT;
  protected readonly ticks = [0, 25, 50, 75, 100];

  protected readonly dots = computed(() => trendDots(this.points()));
  protected readonly path = computed(() => {
    const dots = this.dots();
    return dots.length > 1 ? dots.map((dot) => `${dot.x},${dot.y}`).join(' ') : '';
  });
  protected readonly guides = computed(() => {
    const thresholds = this.thresholds();
    return thresholds
      ? [
          { value: thresholds.a, color: TIER_HEX.A },
          { value: thresholds.b, color: TIER_HEX.B },
          { value: thresholds.c, color: TIER_HEX.C },
        ]
      : [];
  });

  protected yOf(value: number): number {
    return PAD_TOP + (1 - value / 100) * (HEIGHT - PAD_TOP - PAD_BOTTOM);
  }
}
