import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ChartSeries {
  label: string;
  color: string;
  values: (number | null)[];
}

const WIDTH = 320;
const HEIGHT = 100;
const PAD = 6;

/** Builds the SVG polyline points of a series scaled to a common maximum; null values break the line (returned as separate segments). */
export function chartSegments(values: (number | null)[], max: number): string[] {
  const segments: string[] = [];
  let current: string[] = [];
  const step = values.length > 1 ? (WIDTH - PAD * 2) / (values.length - 1) : 0;
  values.forEach((value, index) => {
    if (value === null || Number.isNaN(value)) {
      if (current.length > 0) {
        segments.push(current.join(' '));
        current = [];
      }
      return;
    }
    const x = PAD + index * step;
    const y = HEIGHT - PAD - (max > 0 ? (value / max) * (HEIGHT - PAD * 2) : 0);
    current.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  });
  if (current.length > 0) {
    segments.push(current.join(' '));
  }
  return segments;
}

/** Dependency-free line chart (SVG) of one or more series that share the same x positions. */
@Component({
  selector: 'app-obs-line-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.viewBox]="'0 0 320 100'" preserveAspectRatio="none" role="img" [attr.aria-label]="label()" class="obs-chart">
      <line x1="6" y1="94" x2="314" y2="94" stroke="currentColor" stroke-opacity="0.2" />
      @for (line of lines(); track line.label) {
        @for (points of line.segments; track $index) {
          <polyline [attr.points]="points" fill="none" [attr.stroke]="line.color" stroke-width="2" vector-effect="non-scaling-stroke" />
        }
      }
    </svg>
    <div class="obs-chart-legend">
      @for (line of lines(); track line.label) {
        <span><i [style.background]="line.color"></i>{{ line.label }}</span>
      }
      <span class="max">max {{ max() }}</span>
    </div>
  `,
  styles: [
    `
      :host { display: block; }
      .obs-chart { width: 100%; height: 100px; }
      .obs-chart-legend { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; }
      .obs-chart-legend i { display: inline-block; width: 10px; height: 10px; margin-right: 4px; border-radius: 2px; }
      .obs-chart-legend .max { margin-left: auto; opacity: 0.6; }
    `,
  ],
})
export class LineChartComponent {
  readonly series = input.required<ChartSeries[]>();
  readonly label = input<string>('');

  readonly max = computed(() => {
    const all = this.series().flatMap((serie) => serie.values.filter((value): value is number => value !== null));
    return all.length > 0 ? Math.round(Math.max(...all) * 100) / 100 : 0;
  });

  readonly lines = computed(() =>
    this.series().map((serie) => ({ label: serie.label, color: serie.color, segments: chartSegments(serie.values, this.max()) })),
  );
}
