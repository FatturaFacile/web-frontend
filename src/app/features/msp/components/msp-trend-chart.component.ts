import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  viewChild,
} from '@angular/core';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { MspTrendPoint, TranslateService } from '@core';

/** Series names of the chart (already translated). */
export interface MspTrendLabels {
  mrr: string;
  arr: string;
}

/** The ECharts option of the MRR / ARR trend; null when there is nothing to draw. */
export function trendOption(
  trend: readonly MspTrendPoint[],
  labels: MspTrendLabels,
): EChartsCoreOption | null {
  if (trend.length === 0) {
    return null;
  }
  return {
    tooltip: { trigger: 'axis' },
    legend: { data: [labels.mrr, labels.arr] },
    grid: { left: 48, right: 24, top: 40, bottom: 32 },
    xAxis: { type: 'category', data: trend.map((point) => point.date) },
    yAxis: { type: 'value' },
    series: [
      { name: labels.mrr, type: 'line', smooth: true, data: trend.map((point) => point.mrr) },
      { name: labels.arr, type: 'line', smooth: true, data: trend.map((point) => point.arr) },
    ],
  };
}

/**
 * MRR / ARR trend. ECharts is loaded the first time the chart is shown, so it stays out of the initial bundle, and the chart
 * follows the size of its container.
 */
@Component({
  selector: 'app-msp-trend-chart',
  template: `<div
    #host
    class="chart"
    role="img"
    data-test="trend-chart"
    [attr.aria-label]="label()"
  ></div>`,
  styles: [':host{display:block}.chart{width:100%;height:280px}'],
})
export class MspTrendChartComponent {
  private readonly i18n = inject(TranslateService);

  readonly trend = input.required<readonly MspTrendPoint[]>();
  /** Accessible description of the chart. */
  readonly label = input<string>('');
  readonly mrrLabel = input<string>('MRR');
  readonly arrLabel = input<string>('ARR');

  private readonly host = viewChild.required<ElementRef<HTMLElement>>('host');
  private readonly option = computed(() =>
    trendOption(this.trend(), { mrr: this.mrrLabel(), arr: this.arrLabel() }),
  );
  private instance: ECharts | null = null;
  private observer: ResizeObserver | null = null;
  private disposed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.disposed = true;
      this.observer?.disconnect();
      this.instance?.dispose();
    });

    effect(() => {
      // Re-draw when the language changes: the series names are translated.
      this.i18n.currentLanguage();
      const option = this.option();
      const element = this.host().nativeElement;

      if (option === null) {
        this.instance?.clear();
        return;
      }

      void this.draw(element, option);
    });
  }

  private async draw(element: HTMLElement, option: EChartsCoreOption): Promise<void> {
    const echarts = await loadEcharts();

    if (this.disposed) {
      return;
    }

    if (this.instance === null) {
      this.instance = echarts.init(element);

      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.instance?.resize());
        this.observer.observe(element);
      }
    }

    this.instance.setOption(option, true);
    this.instance.resize();
  }
}

let loaded: Promise<typeof import('echarts/core')> | null = null;

function loadEcharts(): Promise<typeof import('echarts/core')> {
  loaded ??= (async () => {
    const [core, charts, components, renderers] = await Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers'),
    ]);
    core.use([
      charts.LineChart,
      components.GridComponent,
      components.TooltipComponent,
      components.LegendComponent,
      renderers.CanvasRenderer,
    ]);

    return core;
  })();

  return loaded;
}
