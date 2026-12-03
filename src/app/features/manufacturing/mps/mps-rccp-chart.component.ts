import { Component, computed, inject } from '@angular/core';
import { TranslatePipe } from '@shared';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MpsStore } from './mps.store';
import { buildChartModel, OVERLOAD_COLOR } from './mps.utils';

const WIDTH = 960;
const HEIGHT = 260;

/**
 * Macro rough-cut capacity chart (RCCP): per bucket one bar per critical work centre showing its load (required hours over
 * available hours), a dashed line at 100 % and red bars where a work centre is overloaded. It reads the RCCP series of the
 * matrix, which the store reloads after every edit, so it follows the plan live. Drawn as SVG; no chart library is installed.
 */
@Component({
  selector: 'app-mps-rccp-chart',
  imports: [TranslatePipe, NzTagModule],
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      margin-bottom: 8px;
    }
    h3 {
      margin: 0 12px 0 0;
      font-size: 15px;
    }
    svg {
      width: 100%;
      height: auto;
      max-height: 300px;
    }
    .axis {
      stroke: var(--ant-border-color-base, #d9d9d9);
      stroke-width: 1;
    }
    .tick {
      fill: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
      font-size: 10px;
    }
    .threshold {
      stroke: #cf1322;
      stroke-width: 1.5;
      stroke-dasharray: 6 4;
    }
    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 4px;
      font-size: 12px;
    }
    .swatch {
      display: inline-block;
      width: 10px;
      height: 10px;
      border-radius: 2px;
      margin-right: 4px;
    }
    .muted {
      color: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
    }
  `,
  template: `
    <section data-testid="rccp-chart" [attr.aria-label]="'MPS.RCCP_TITLE' | translate">
      <div class="head">
        <h3>{{ 'MPS.RCCP_TITLE' | translate }}</h3>
        @if (store.overloadedCount() > 0) {
          <nz-tag nzColor="error" data-testid="rccp-overloaded">{{
            'MPS.RCCP_OVERLOADED' | translate: { count: store.overloadedCount() }
          }}</nz-tag>
        } @else if (model().bars.length > 0) {
          <nz-tag nzColor="success">{{ 'MPS.RCCP_WITHIN_CAPACITY' | translate }}</nz-tag>
        }
      </div>

      @if (model().bars.length === 0) {
        <p class="muted" data-testid="rccp-empty">{{ 'MPS.RCCP_EMPTY' | translate }}</p>
      } @else {
        <svg
          [attr.viewBox]="'0 0 ' + model().width + ' ' + model().height"
          role="img"
          [attr.aria-label]="'MPS.RCCP_TITLE' | translate"
        >
          @for (tick of model().ticks; track tick.value) {
            <line
              class="axis"
              [attr.x1]="model().plotLeft"
              [attr.x2]="model().plotRight"
              [attr.y1]="tick.y"
              [attr.y2]="tick.y"
            />
            <text
              class="tick"
              [attr.x]="model().plotLeft - 6"
              [attr.y]="tick.y + 3"
              text-anchor="end"
            >
              {{ tick.value }}%
            </text>
          }
          @for (bar of model().bars; track bar.key) {
            <rect
              data-testid="rccp-bar"
              [attr.x]="bar.x"
              [attr.y]="bar.y"
              [attr.width]="bar.width"
              [attr.height]="bar.height"
              [attr.fill]="bar.color"
              [attr.data-overloaded]="bar.overloaded"
            >
              <title>{{ bar.title }}</title>
            </rect>
          }
          <line
            class="threshold"
            data-testid="rccp-threshold"
            [attr.x1]="model().plotLeft"
            [attr.x2]="model().plotRight"
            [attr.y1]="model().thresholdY"
            [attr.y2]="model().thresholdY"
          />
          <text
            class="tick"
            [attr.x]="model().plotRight"
            [attr.y]="model().thresholdY - 4"
            text-anchor="end"
          >
            100%
          </text>
          @for (label of model().labels; track label.x) {
            <text
              class="tick"
              [attr.x]="label.x"
              [attr.y]="model().plotBottom + 14"
              text-anchor="middle"
            >
              {{ label.text }}
            </text>
          }
        </svg>
        <div class="legend">
          @for (entry of model().legend; track entry.name) {
            <span
              ><span class="swatch" [style.background]="entry.color"></span>{{ entry.name }}</span
            >
          }
          <span
            ><span class="swatch" [style.background]="overloadColor"></span
            >{{ 'MPS.RCCP_OVERLOAD_LEGEND' | translate }}</span
          >
        </div>
      }
    </section>
  `,
})
export class MpsRccpChartComponent {
  protected readonly store = inject(MpsStore);
  protected readonly overloadColor = OVERLOAD_COLOR;

  protected readonly model = computed(() =>
    buildChartModel(
      this.store.rccp() ?? { work_centers: [], overloaded_buckets: 0, generated_at: null },
      WIDTH,
      HEIGHT,
    ),
  );
}
