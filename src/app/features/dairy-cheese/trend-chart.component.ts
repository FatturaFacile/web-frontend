import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

const WIDTH = 300;
const HEIGHT = 80;
const PAD = 6;

/** A small line chart (inline SVG) of a series of values, with the last value marked. */
@Component({
  selector: 'app-dairy-trend-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="chart"
      [attr.viewBox]="'0 0 ' + width + ' ' + height"
      preserveAspectRatio="none"
      role="img"
      [attr.aria-label]="label()"
    >
      <polyline class="line" fill="none" [attr.points]="points()" [attr.stroke]="color()" />
      @if (last(); as point) {
        <circle [attr.cx]="point.x" [attr.cy]="point.y" r="3" [attr.fill]="color()" />
      }
    </svg>
  `,
  styles: `
    .chart {
      width: 100%;
      height: 80px;
      display: block;
    }

    .line {
      stroke-width: 2;
      vector-effect: non-scaling-stroke;
    }
  `,
})
export class TrendChartComponent {
  readonly values = input.required<number[]>();
  readonly label = input<string>('');
  readonly color = input<string>('#1677ff');

  protected readonly width = WIDTH;
  protected readonly height = HEIGHT;

  private readonly coordinates = computed(() => {
    const values = this.values();
    if (values.length === 0) {
      return [] as { x: number; y: number }[];
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const step = values.length > 1 ? (WIDTH - 2 * PAD) / (values.length - 1) : 0;
    return values.map((value, index) => ({
      x: PAD + index * step,
      y: HEIGHT - PAD - ((value - min) / span) * (HEIGHT - 2 * PAD),
    }));
  });

  protected readonly points = computed(() =>
    this.coordinates()
      .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
      .join(' '),
  );

  protected readonly last = computed(() => {
    const list = this.coordinates();
    return list.length > 0 ? list[list.length - 1] : null;
  });
}
