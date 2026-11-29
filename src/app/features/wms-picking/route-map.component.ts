import { Component, computed, input, output } from '@angular/core';
import { WpLocation, WpTaskLine } from '@core';
import { TranslatePipe } from '@shared';
import { buildRouteMap, WpMapStep } from './wms-picking.util';

/**
 * A schematic of the warehouse floor with the serpentine walk: aisles as lanes, bins as points numbered by route
 * sequence, the path with direction arrows from the depot and back. The ordered pick table next to it is the text
 * equivalent of the drawing.
 */
@Component({
  selector: 'app-route-map',
  imports: [TranslatePipe],
  template: `
    <div class="map-frame" data-test="route-map">
      <svg
        role="img"
        [attr.viewBox]="'0 0 ' + map().size.width + ' ' + map().size.height"
        [attr.aria-label]="'WMSPICK.UI.map.label' | translate"
      >
        @for (aisle of map().aisles; track aisle.label) {
          <rect
            class="aisle"
            [attr.x]="aisle.x - aisle.width / 2"
            [attr.y]="aisle.y1 - 8"
            [attr.width]="aisle.width"
            [attr.height]="aisle.y2 - aisle.y1 + 16"
            rx="4"
          />
          <text
            class="aisle-label"
            [attr.x]="aisle.x"
            [attr.y]="aisle.y1 - 14"
            text-anchor="middle"
          >
            {{ aisle.label }}
          </text>
        }

        <polyline class="path" [attr.points]="map().path" fill="none" />

        @for (arrow of map().arrows; track $index) {
          <polygon
            class="arrow"
            points="-5,-4 5,0 -5,4"
            [attr.transform]="
              'translate(' + arrow.x + ',' + arrow.y + ') rotate(' + arrow.angle + ')'
            "
          />
        }

        <g
          class="depot"
          [attr.transform]="'translate(' + map().depot.x + ',' + map().depot.y + ')'"
        >
          <rect x="-9" y="-9" width="18" height="18" rx="3" />
          <text y="22" text-anchor="middle">{{ 'WMSPICK.UI.map.depot' | translate }}</text>
        </g>

        @for (step of map().steps; track step.lineId) {
          <g
            class="step"
            tabindex="0"
            role="button"
            [class.active]="step.lineId === selectedLineId()"
            [class.done]="step.status === 'picked'"
            [class.short]="step.status === 'short_picked'"
            [attr.transform]="'translate(' + step.x + ',' + step.y + ')'"
            [attr.aria-label]="('WMSPICK.UI.map.step' | translate) + ' ' + step.sequence"
            (click)="select(step)"
            (keydown.enter)="select(step)"
          >
            <circle r="11" />
            <text y="4" text-anchor="middle">{{ step.sequence }}</text>
          </g>
        }
      </svg>
    </div>
  `,
  styles: [
    `
      .map-frame {
        overflow: auto;
        border: 1px solid var(--ff-color-border, var(--ant-color-border));
        border-radius: 8px;
        background: var(--ff-color-surface, var(--ant-color-bg-container));
      }
      svg {
        display: block;
        width: 100%;
        height: auto;
        min-width: 520px;
      }
      .aisle {
        fill: var(--ff-color-fill, var(--ant-color-fill-quaternary));
        stroke: var(--ff-color-border, var(--ant-color-border));
      }
      .aisle-label,
      .depot text {
        font-size: 11px;
        fill: var(--ff-color-text-secondary, var(--ant-color-text-secondary));
      }
      .path {
        stroke: var(--ff-color-primary, var(--ant-color-primary));
        stroke-width: 2.5;
        stroke-linejoin: round;
        opacity: 0.8;
      }
      .arrow {
        fill: var(--ff-color-primary, var(--ant-color-primary));
      }
      .depot rect {
        fill: var(--ff-color-text, var(--ant-color-text));
      }
      .step {
        cursor: pointer;
        outline: none;
      }
      .step circle {
        fill: var(--ff-color-primary, var(--ant-color-primary));
        stroke: var(--ff-color-surface, var(--ant-color-bg-container));
        stroke-width: 2;
      }
      .step text {
        font-size: 11px;
        font-weight: 700;
        fill: #fff;
      }
      .step.done circle {
        fill: var(--ff-color-success, var(--ant-color-success));
      }
      .step.short circle {
        fill: var(--ff-color-warning, var(--ant-color-warning));
      }
      .step.active circle,
      .step:focus-visible circle {
        stroke: var(--ff-color-text, var(--ant-color-text));
        stroke-width: 3;
      }
    `,
  ],
})
export class RouteMapComponent {
  readonly lines = input<readonly WpTaskLine[]>([]);
  readonly locations = input<readonly WpLocation[]>([]);
  readonly selectedLineId = input<string | null>(null);
  readonly stepSelected = output<string>();

  protected readonly map = computed(() => buildRouteMap(this.lines(), this.locations()));

  protected select(step: WpMapStep): void {
    this.stepSelected.emit(step.lineId);
  }
}
