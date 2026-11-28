import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { BeMapApiary, BeOverlap } from '@core';
import { TranslatePipe } from '@shared';
import {
  fitView,
  isLocated,
  MapView,
  markersOf,
  panBy,
  visibleTiles,
  zoomBy,
} from './beekeeping-map.util';

export const MAP_WIDTH = 900;
export const MAP_HEIGHT = 520;

/**
 * GIS map of the apiaries: OpenStreetMap tiles with a pin per apiary and its foraging circle (3 km by default). Circles that
 * overlap are drawn in red: those apiaries share flora and varroa pressure. Drag to pan, the buttons zoom or fit all apiaries.
 */
@Component({
  selector: 'app-bee-apiary-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, TranslatePipe],
  styles: [
    `
      .map-wrap {
        position: relative;
        border: 1px solid #d9d9d9;
        border-radius: 8px;
        overflow: hidden;
        touch-action: none;
      }
      svg {
        width: 100%;
        height: auto;
        display: block;
        cursor: grab;
        background: #e5e7eb;
      }
      .controls {
        position: absolute;
        top: 8px;
        right: 8px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .attribution {
        position: absolute;
        bottom: 2px;
        right: 6px;
        font-size: 10px;
        background: rgba(255, 255, 255, 0.75);
        padding: 0 4px;
      }
      .legend {
        display: flex;
        gap: 16px;
        flex-wrap: wrap;
        margin-top: 8px;
        font-size: 12px;
      }
      .legend i {
        display: inline-block;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        margin-right: 4px;
        vertical-align: middle;
      }
    `,
  ],
  template: `
    <div class="map-wrap">
      <svg
        [attr.viewBox]="'0 0 ' + width + ' ' + height"
        role="img"
        [attr.aria-label]="'beekeeping.map.title' | translate"
        (pointerdown)="startDrag($event)"
        (pointermove)="drag($event)"
        (pointerup)="endDrag()"
        (pointerleave)="endDrag()"
      >
        @for (tile of tiles(); track tile.key) {
          <image
            [attr.href]="tile.url"
            [attr.x]="tile.x"
            [attr.y]="tile.y"
            width="256"
            height="256"
          />
        }
        @for (marker of markers(); track marker.apiary.id) {
          <circle
            [attr.cx]="marker.x"
            [attr.cy]="marker.y"
            [attr.r]="marker.radius"
            [attr.fill]="marker.overlapping ? '#dc2626' : '#f59e0b'"
            [attr.fill-opacity]="0.22"
            [attr.stroke]="marker.overlapping ? '#b91c1c' : '#d97706'"
            stroke-width="2"
          />
        }
        @for (marker of markers(); track marker.apiary.id) {
          <g
            class="pin"
            tabindex="0"
            role="button"
            [attr.aria-label]="marker.apiary.name"
            (click)="selected.emit(marker.apiary.id)"
            (keydown.enter)="selected.emit(marker.apiary.id)"
          >
            <circle
              [attr.cx]="marker.x"
              [attr.cy]="marker.y"
              r="13"
              [attr.fill]="marker.apiary.locked_hives > 0 ? '#dc2626' : '#92400e'"
              stroke="#fff"
              stroke-width="2"
            />
            <text
              [attr.x]="marker.x"
              [attr.y]="marker.y + 4"
              text-anchor="middle"
              fill="#fff"
              font-size="11"
              font-weight="bold"
            >
              {{ marker.apiary.hive_count }}
            </text>
            <text
              [attr.x]="marker.x"
              [attr.y]="marker.y - 18"
              text-anchor="middle"
              font-size="12"
              font-weight="bold"
              fill="#111"
              stroke="#fff"
              stroke-width="3"
              paint-order="stroke"
            >
              {{ marker.apiary.code }}
            </text>
          </g>
        }
      </svg>
      <div class="controls">
        <button
          nz-button
          nzSize="large"
          (click)="zoom(1)"
          [attr.aria-label]="'beekeeping.map.zoomIn' | translate"
        >
          +
        </button>
        <button
          nz-button
          nzSize="large"
          (click)="zoom(-1)"
          [attr.aria-label]="'beekeeping.map.zoomOut' | translate"
        >
          −
        </button>
        <button nz-button nzSize="large" (click)="fit()">
          {{ 'beekeeping.map.fit' | translate }}
        </button>
      </div>
      <span class="attribution">© OpenStreetMap</span>
    </div>
    <div class="legend">
      <span
        ><i style="background: #f59e0b"></i>{{ 'beekeeping.map.legendRadius' | translate }}</span
      >
      <span
        ><i style="background: #dc2626"></i>{{ 'beekeeping.map.legendOverlap' | translate }} ({{
          overlaps().length
        }})</span
      >
      <span><i style="background: #92400e"></i>{{ 'beekeeping.map.legendHives' | translate }}</span>
    </div>
    @if (unlocated() > 0) {
      <p class="legend">{{ 'beekeeping.map.unlocated' | translate: { count: unlocated() } }}</p>
    }
  `,
})
export class ApiaryMapComponent {
  readonly apiaries = input<readonly BeMapApiary[]>([]);
  readonly overlaps = input<readonly BeOverlap[]>([]);
  readonly selected = output<string>();

  readonly width = MAP_WIDTH;
  readonly height = MAP_HEIGHT;
  readonly view = signal<MapView>(fitView([], MAP_WIDTH, MAP_HEIGHT));
  private dragging: { x: number; y: number } | null = null;

  readonly tiles = computed(() => visibleTiles(this.view(), this.width, this.height));
  readonly markers = computed(() =>
    markersOf(this.apiaries(), this.view(), this.width, this.height),
  );
  readonly unlocated = computed(
    () => this.apiaries().filter((apiary) => !isLocated(apiary)).length,
  );

  constructor() {
    effect(() => {
      const apiaries = this.apiaries();
      untracked(() => this.view.set(fitView(apiaries, this.width, this.height)));
    });
  }

  fit(): void {
    this.view.set(fitView(this.apiaries(), this.width, this.height));
  }

  zoom(delta: number): void {
    this.view.update((view) => zoomBy(view, delta));
  }

  startDrag(event: PointerEvent): void {
    this.dragging = { x: event.clientX, y: event.clientY };
  }

  drag(event: PointerEvent): void {
    if (this.dragging === null) {
      return;
    }
    const target = event.currentTarget as SVGElement | null;
    const scale = target ? this.width / Math.max(1, target.getBoundingClientRect().width) : 1;
    this.view.update((view) =>
      panBy(
        view,
        (event.clientX - (this.dragging?.x ?? 0)) * scale,
        (event.clientY - (this.dragging?.y ?? 0)) * scale,
      ),
    );
    this.dragging = { x: event.clientX, y: event.clientY };
  }

  endDrag(): void {
    this.dragging = null;
  }
}
