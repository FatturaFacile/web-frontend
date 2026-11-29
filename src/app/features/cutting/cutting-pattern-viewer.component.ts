import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { CutJobParameters, CutLeftoverZone, CutPattern, CutPlacement } from '@core';
import { TranslatePipe } from '@shared';
import {
  centroid,
  CutViewBox,
  cutsUpTo,
  fitViewBox,
  formatMm,
  groupColor,
  groupKeyOf,
  leftoverRect,
  panViewBox,
  patternHeight,
  placementOutline,
  pointsAttr,
  stepsOf,
  viewBoxAttr,
  zoomLevel,
  zoomViewBox,
} from './cutting.util';

/** A piece ready to draw: its contour, colour, label and whether the playback has cut it. */
export interface DrawnPiece {
  placement: CutPlacement;
  points: string;
  color: string;
  number: number;
  center: [number, number];
  cut: boolean;
}

/** A free area ready to draw. */
export interface DrawnLeftover {
  zone: CutLeftoverZone;
  rect: { x: number; y: number; w: number; h: number };
  barcode: string | null;
  value: number | null;
}

/**
 * Interactive viewer of one cutting pattern, drawn to scale in SVG: the bar or sheet with its trims, the kerf gaps, the pieces (mitred ends and
 * true-shape contours included) coloured per order / customer, the mapped defect zones, the numbered guillotine cut lines with their stage,
 * the reusable remnants (green, with size and barcode) and the scrap (red). Wheel / buttons / keys zoom, dragging pans, hovering a piece shows
 * its card, and the playback walks the cuts step by step. Colours come from the design tokens so it follows the light and dark themes.
 */
@Component({
  selector: 'app-cutting-pattern-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, TranslatePipe],
  styleUrl: './cutting-pattern-viewer.component.scss',
  template: `
    <div
      class="viewer-toolbar"
      role="toolbar"
      [attr.aria-label]="'CUTTING.UI.viewer.toolbar' | translate"
    >
      <button
        nz-button
        nzSize="small"
        type="button"
        data-test="zoom-in"
        (click)="zoom(1.25)"
        [attr.aria-label]="'CUTTING.UI.viewer.zoom_in' | translate"
      >
        +
      </button>
      <button
        nz-button
        nzSize="small"
        type="button"
        data-test="zoom-out"
        (click)="zoom(0.8)"
        [attr.aria-label]="'CUTTING.UI.viewer.zoom_out' | translate"
      >
        −
      </button>
      <button nz-button nzSize="small" type="button" data-test="zoom-reset" (click)="reset()">
        {{ 'CUTTING.UI.viewer.reset' | translate }}
      </button>
      <span class="hint" data-test="zoom-level">{{ zoomText() }}</span>
      <span class="spacer"></span>
      @if (steps().length > 0) {
        <span class="hint"
          >{{ 'CUTTING.UI.viewer.step' | translate }} {{ step() }} / {{ maxStep() }}</span
        >
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="step-first"
          [disabled]="step() === 0"
          (click)="goTo(0)"
          [attr.aria-label]="'CUTTING.UI.viewer.first' | translate"
        >
          ⏮
        </button>
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="step-prev"
          [disabled]="step() === 0"
          (click)="goTo(step() - 1)"
          [attr.aria-label]="'CUTTING.UI.viewer.prev' | translate"
        >
          ◀
        </button>
        <button nz-button nzSize="small" type="button" data-test="step-play" (click)="togglePlay()">
          {{ (playing() ? 'CUTTING.UI.viewer.pause' : 'CUTTING.UI.viewer.play') | translate }}
        </button>
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="step-next"
          [disabled]="step() >= maxStep()"
          (click)="goTo(step() + 1)"
          [attr.aria-label]="'CUTTING.UI.viewer.next' | translate"
        >
          ▶
        </button>
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="step-last"
          [disabled]="step() >= maxStep()"
          (click)="goTo(maxStep())"
          [attr.aria-label]="'CUTTING.UI.viewer.last' | translate"
        >
          ⏭
        </button>
      }
    </div>

    <div
      class="viewer-frame"
      tabindex="0"
      role="group"
      [attr.aria-label]="'CUTTING.UI.viewer.aria' | translate"
      (keydown)="onKey($event)"
    >
      <svg
        #canvas
        class="viewer-svg"
        data-test="viewer-svg"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        [attr.viewBox]="viewBoxText()"
        [style.aspect-ratio]="box().w + ' / ' + box().h"
        [attr.aria-label]="'CUTTING.UI.viewer.aria' | translate"
        (wheel)="onWheel($event, canvas)"
        (pointerdown)="onDown($event, canvas)"
        (pointermove)="onMove($event, canvas)"
        (pointerup)="onUp()"
        (pointerleave)="onUp()"
      >
        <defs>
          <pattern
            [attr.id]="id('reusable')"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="14" height="14" class="hatch-reusable-bg"></rect>
            <line x1="0" y1="0" x2="0" y2="14" class="hatch-reusable-line" stroke-width="4"></line>
          </pattern>
          <pattern
            [attr.id]="id('scrap')"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="14" height="14" class="hatch-scrap-bg"></rect>
            <line x1="0" y1="0" x2="0" y2="14" class="hatch-scrap-line" stroke-width="4"></line>
          </pattern>
          <pattern
            [attr.id]="id('defect')"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="10" height="10" class="hatch-defect-bg"></rect>
            <line x1="0" y1="0" x2="0" y2="10" class="hatch-defect-line" stroke-width="3"></line>
          </pattern>
        </defs>

        <rect
          class="stock"
          data-test="stock"
          x="0"
          y="0"
          [attr.width]="pattern().stock.length_mm"
          [attr.height]="height()"
        ></rect>

        @if (headTrim() > 0) {
          <rect
            class="trim"
            data-test="head-trim"
            x="0"
            y="0"
            [attr.width]="headTrim()"
            [attr.height]="height()"
            [attr.fill]="'url(#' + id('scrap') + ')'"
          ></rect>
        }
        @if (tailStart() < pattern().stock.length_mm) {
          <rect
            class="trim"
            data-test="tail-trim"
            [attr.x]="tailStart()"
            y="0"
            [attr.width]="pattern().stock.length_mm - tailStart()"
            [attr.height]="height()"
            [attr.fill]="'url(#' + id('scrap') + ')'"
          ></rect>
        }

        @if (grain()) {
          <g class="grain" aria-hidden="true">
            @for (row of grainRows(); track row) {
              <line
                [attr.x1]="20"
                [attr.x2]="pattern().stock.length_mm - 20"
                [attr.y1]="row"
                [attr.y2]="row"
              ></line>
            }
          </g>
        }

        @for (zone of leftovers(); track $index) {
          <g
            class="leftover"
            [class.reusable]="zone.zone.reusable"
            [class.scrap]="!zone.zone.reusable"
            [attr.data-test]="zone.zone.reusable ? 'remnant-zone' : 'scrap-zone'"
          >
            <rect
              [attr.x]="zone.rect.x"
              [attr.y]="zone.rect.y"
              [attr.width]="zone.rect.w"
              [attr.height]="zone.rect.h"
              [attr.fill]="'url(#' + id(zone.zone.reusable ? 'reusable' : 'scrap') + ')'"
            ></rect>
            @if (zone.zone.reusable && zone.rect.w > fontSize() * 6) {
              <text
                class="remnant-text"
                [attr.x]="zone.rect.x + zone.rect.w / 2"
                [attr.y]="zone.rect.y + zone.rect.h / 2 - fontSize() * 0.2"
                text-anchor="middle"
                [attr.font-size]="fontSize()"
              >
                {{ dimension(zone) }}
              </text>
              @if (zone.barcode) {
                <text
                  class="remnant-code"
                  data-test="remnant-barcode"
                  [attr.x]="zone.rect.x + zone.rect.w / 2"
                  [attr.y]="zone.rect.y + zone.rect.h / 2 + fontSize() * 1.1"
                  text-anchor="middle"
                  [attr.font-size]="fontSize() * 0.8"
                >
                  {{ zone.barcode }}
                </text>
              }
            }
          </g>
        }

        @for (defect of pattern().defect_zones; track $index) {
          <rect
            class="defect"
            data-test="defect-zone"
            [attr.x]="defect.x"
            [attr.y]="defect.y"
            [attr.width]="defect.width"
            [attr.height]="defect.height"
            [attr.fill]="'url(#' + id('defect') + ')'"
          ></rect>
        }

        @for (piece of pieces(); track piece.placement.id) {
          <g
            class="piece"
            data-test="piece"
            tabindex="0"
            role="button"
            [class.cut]="piece.cut"
            [class.pending]="!piece.cut"
            [class.confirmed]="piece.placement.cut_confirmed"
            [class.hovered]="hovered()?.id === piece.placement.id"
            [attr.aria-label]="pieceLabel(piece)"
            (mouseenter)="hover(piece.placement, $event)"
            (mousemove)="hover(piece.placement, $event)"
            (mouseleave)="hover(null, $event)"
            (focus)="hover(piece.placement, null)"
            (blur)="hover(null, null)"
            (click)="select(piece.placement)"
            (keydown.enter)="select(piece.placement)"
          >
            <polygon [attr.points]="piece.points" [attr.fill]="piece.color"></polygon>
            <text
              class="piece-number"
              [attr.x]="piece.center[0]"
              [attr.y]="piece.center[1] + fontSize() * 0.35"
              text-anchor="middle"
              [attr.font-size]="fontSize()"
            >
              {{ piece.number }}
            </text>
          </g>
        }

        @if (kerf() > 0 && linear()) {
          @for (cut of visibleCuts(); track cut.sequence) {
            <rect
              class="kerf"
              data-test="kerf"
              [attr.x]="cut.position"
              y="0"
              [attr.width]="kerf()"
              [attr.height]="height()"
            ></rect>
          }
        }

        @if (!linear()) {
          @for (cut of visibleCuts(); track cut.sequence) {
            @if (cut.orientation === 'H') {
              <line
                class="cut-line"
                [class]="'cut-line stage-' + cut.stage"
                data-test="cut-line"
                [attr.x1]="cut.from"
                [attr.x2]="cut.to"
                [attr.y1]="cut.position"
                [attr.y2]="cut.position"
              ></line>
              <g class="badge" [class]="'badge stage-' + cut.stage" data-test="cut-badge">
                <circle
                  [attr.cx]="cut.from + badgeRadius() * 1.5"
                  [attr.cy]="cut.position"
                  [attr.r]="badgeRadius()"
                ></circle>
                <text
                  [attr.x]="cut.from + badgeRadius() * 1.5"
                  [attr.y]="cut.position + fontSize() * 0.35"
                  text-anchor="middle"
                  [attr.font-size]="fontSize() * 0.9"
                >
                  {{ cut.sequence }}
                </text>
              </g>
            } @else if (cut.orientation === 'V') {
              <line
                class="cut-line"
                [class]="'cut-line stage-' + cut.stage"
                data-test="cut-line"
                [attr.x1]="cut.position"
                [attr.x2]="cut.position"
                [attr.y1]="cut.from"
                [attr.y2]="cut.to"
              ></line>
              <g class="badge" [class]="'badge stage-' + cut.stage" data-test="cut-badge">
                <circle
                  [attr.cx]="cut.position"
                  [attr.cy]="cut.from + badgeRadius() * 1.5"
                  [attr.r]="badgeRadius()"
                ></circle>
                <text
                  [attr.x]="cut.position"
                  [attr.y]="cut.from + badgeRadius() * 1.5 + fontSize() * 0.35"
                  text-anchor="middle"
                  [attr.font-size]="fontSize() * 0.9"
                >
                  {{ cut.sequence }}
                </text>
              </g>
            }
          }
        } @else {
          @for (cut of visibleCuts(); track cut.sequence) {
            <g class="badge stage-1" data-test="cut-badge">
              <circle
                [attr.cx]="cut.position"
                [attr.cy]="-badgeRadius() * 1.4"
                [attr.r]="badgeRadius()"
              ></circle>
              <text
                [attr.x]="cut.position"
                [attr.y]="-badgeRadius() * 1.4 + fontSize() * 0.35"
                text-anchor="middle"
                [attr.font-size]="fontSize() * 0.9"
              >
                {{ cut.sequence }}
              </text>
            </g>
          }
        }
      </svg>

      @if (hovered(); as placement) {
        <div
          class="viewer-tooltip"
          data-test="tooltip"
          role="status"
          [style.left.px]="tip().x"
          [style.top.px]="tip().y"
        >
          <strong>{{
            placement.label ||
              ('CUTTING.UI.viewer.piece' | translate) + ' ' + (placement.piece_index + 1)
          }}</strong>
          <div>{{ size(placement) }}</div>
          @if (placement.left_angle_deg !== 90 || placement.right_angle_deg !== 90) {
            <div>
              {{ 'CUTTING.UI.viewer.angles' | translate }}: {{ placement.left_angle_deg }}° /
              {{ placement.right_angle_deg }}°
            </div>
          }
          <div>
            {{ 'CUTTING.UI.viewer.step' | translate }} {{ placement.step_sequence }} ·
            {{ 'CUTTING.UI.viewer.stage' | translate }} {{ placement.guillotine_stage }}
          </div>
          @if (placement.assembly_position) {
            <div>
              {{ 'CUTTING.UI.field.assembly_position' | translate }}:
              {{ placement.assembly_position }}
            </div>
          }
          @if (placement.customer_reference) {
            <div>
              {{ 'CUTTING.UI.field.customer_reference' | translate }}:
              {{ placement.customer_reference }}
            </div>
          }
          @if (placement.source_reference) {
            <div>
              {{ 'CUTTING.UI.field.source_reference' | translate }}:
              {{ placement.source_reference }}
            </div>
          }
        </div>
      }
    </div>

    <div class="viewer-legend" data-test="legend">
      <span class="swatch reusable"></span> {{ 'CUTTING.UI.viewer.legend_remnant' | translate }}
      <span class="swatch scrap"></span> {{ 'CUTTING.UI.viewer.legend_scrap' | translate }}
      <span class="swatch defect"></span> {{ 'CUTTING.UI.viewer.legend_defect' | translate }}
      @if (!linear()) {
        <span class="swatch cut"></span> {{ 'CUTTING.UI.viewer.legend_cut' | translate }}
      }
    </div>
  `,
})
export class CuttingPatternViewerComponent {
  private readonly destroyRef = inject(DestroyRef);
  private timer: ReturnType<typeof setInterval> | null = null;
  private drag: { x: number; y: number; box: CutViewBox } | null = null;

  readonly pattern = input.required<CutPattern>();
  readonly linear = input<boolean>(true);
  readonly parameters = input<CutJobParameters | null>(null);
  readonly pieceSelected = output<CutPlacement>();

  protected readonly box = signal<CutViewBox>({ x: 0, y: 0, w: 1, h: 1 });
  protected readonly hovered = signal<CutPlacement | null>(null);
  protected readonly tip = signal<{ x: number; y: number }>({ x: 0, y: 0 });
  protected readonly step = signal(0);
  protected readonly playing = signal(false);

  protected readonly base = computed(() => fitViewBox(this.pattern()));
  protected readonly height = computed(() => patternHeight(this.pattern()));
  protected readonly steps = computed(() => stepsOf(this.pattern()));
  protected readonly maxStep = computed(() => this.steps().at(-1) ?? 0);
  protected readonly viewBoxText = computed(() => viewBoxAttr(this.box()));
  protected readonly zoomText = computed(() => `${zoomLevel(this.box(), this.base())}×`);
  protected readonly kerf = computed(() => this.parameters()?.blade_kerf_mm ?? 0);
  protected readonly headTrim = computed(() => this.parameters()?.head_trim_mm ?? 0);
  protected readonly tailStart = computed(() => {
    const params = this.parameters();
    return (
      this.pattern().stock.length_mm - (params ? params.tail_trim_mm + params.clamp_grip_mm : 0)
    );
  });
  protected readonly grain = computed(
    () => !this.linear() && (this.parameters()?.enforce_grain_direction ?? false),
  );
  protected readonly grainRows = computed(() => {
    const total = this.height();
    const gap = Math.max(total / 14, 20);
    const rows: number[] = [];
    for (let y = gap; y < total; y += gap) {
      rows.push(Math.round(y));
    }
    return rows;
  });
  protected readonly fontSize = computed(() => Math.max(12, Math.round(this.base().w / 70)));
  protected readonly badgeRadius = computed(() => Math.round(this.fontSize() * 0.9));
  protected readonly visibleCuts = computed(() => cutsUpTo(this.pattern(), this.step()));

  protected readonly pieces = computed<DrawnPiece[]>(() =>
    (this.pattern().placements ?? []).map((placement) => {
      const outline = placementOutline(placement);
      return {
        placement,
        points: pointsAttr(outline),
        color: groupColor(groupKeyOf(placement)),
        number: placement.piece_index + 1,
        center: centroid(outline),
        cut: placement.step_sequence <= this.step(),
      };
    }),
  );

  protected readonly leftovers = computed<DrawnLeftover[]>(() => {
    const pattern = this.pattern();
    return pattern.leftover_zones.map((zone) => {
      const spec = pattern.created_remnant_specs.find(
        (candidate) =>
          Math.abs(candidate.x_mm - zone.x) < 0.05 && Math.abs(candidate.y_mm - zone.y) < 0.05,
      );
      return {
        zone,
        rect: leftoverRect(zone, this.height()),
        barcode: spec?.barcode ?? null,
        value: spec?.unit_cost ?? null,
      };
    });
  });

  constructor() {
    // A new pattern restarts the viewport and shows the finished cutting.
    effect(() => {
      const pattern = this.pattern();
      this.box.set(fitViewBox(pattern));
      this.step.set(stepsOf(pattern).at(-1) ?? 0);
      this.hovered.set(null);
      this.stopPlayback();
    });
    this.destroyRef.onDestroy(() => this.stopPlayback());
  }

  protected id(name: string): string {
    return `cut-${name}-${this.pattern().id}`;
  }

  protected dimension(zone: DrawnLeftover): string {
    return this.linear()
      ? `${formatMm(zone.zone.length)}`
      : `${formatMm(zone.zone.length)} × ${formatMm(zone.zone.width)}`;
  }

  protected size(placement: CutPlacement): string {
    return this.linear()
      ? `${formatMm(placement.length_mm)} × ${formatMm(placement.width_mm)}`
      : `${formatMm(placement.width_mm)} × ${formatMm(placement.height_mm)}`;
  }

  protected pieceLabel(piece: DrawnPiece): string {
    const placement = piece.placement;
    return `${placement.label ?? ''} #${piece.number} ${this.size(placement)}`.trim();
  }

  // --- Zoom and pan ---

  protected zoom(factor: number): void {
    const current = this.box();
    this.box.set(
      zoomViewBox(
        current,
        this.base(),
        factor,
        current.x + current.w / 2,
        current.y + current.h / 2,
      ),
    );
  }

  protected reset(): void {
    this.box.set(this.base());
  }

  protected onWheel(event: WheelEvent, svg: Element): void {
    event.preventDefault();
    const [x, y] = this.toStock(event, svg);
    this.box.set(zoomViewBox(this.box(), this.base(), event.deltaY < 0 ? 1.2 : 1 / 1.2, x, y));
  }

  protected onDown(event: PointerEvent, svg: Element): void {
    this.drag = { x: event.clientX, y: event.clientY, box: this.box() };
    svg.setPointerCapture?.(event.pointerId);
  }

  protected onMove(event: PointerEvent, svg: Element): void {
    if (!this.drag) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    const scale = rect.width > 0 ? this.drag.box.w / rect.width : 1;
    this.box.set(
      panViewBox(
        this.drag.box,
        -(event.clientX - this.drag.x) * scale,
        -(event.clientY - this.drag.y) * scale,
      ),
    );
  }

  protected onUp(): void {
    this.drag = null;
  }

  protected onKey(event: KeyboardEvent): void {
    const pan = this.box().w / 10;
    const actions: Record<string, () => void> = {
      '+': () => this.zoom(1.25),
      '=': () => this.zoom(1.25),
      '-': () => this.zoom(0.8),
      '0': () => this.reset(),
      ArrowLeft: () => this.box.set(panViewBox(this.box(), -pan, 0)),
      ArrowRight: () => this.box.set(panViewBox(this.box(), pan, 0)),
      ArrowUp: () => this.box.set(panViewBox(this.box(), 0, -pan)),
      ArrowDown: () => this.box.set(panViewBox(this.box(), 0, pan)),
    };
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }

  /** Pointer position in stock coordinates (the SVG keeps the aspect ratio of its viewBox, so the mapping is proportional). */
  private toStock(event: { clientX: number; clientY: number }, svg: Element): [number, number] {
    const rect = svg.getBoundingClientRect();
    const box = this.box();
    if (rect.width <= 0 || rect.height <= 0) {
      return [box.x + box.w / 2, box.y + box.h / 2];
    }
    return [
      box.x + ((event.clientX - rect.left) / rect.width) * box.w,
      box.y + ((event.clientY - rect.top) / rect.height) * box.h,
    ];
  }

  // --- Hover and selection ---

  protected hover(placement: CutPlacement | null, event: MouseEvent | null): void {
    this.hovered.set(placement);
    if (event) {
      const frame = (event.currentTarget as Element | null)
        ?.closest('.viewer-frame')
        ?.getBoundingClientRect();
      this.tip.set({
        x: event.clientX - (frame?.left ?? 0) + 12,
        y: event.clientY - (frame?.top ?? 0) + 12,
      });
    }
  }

  protected select(placement: CutPlacement): void {
    this.pieceSelected.emit(placement);
  }

  // --- Step playback ---

  protected goTo(step: number): void {
    this.step.set(Math.max(0, Math.min(this.maxStep(), step)));
  }

  protected togglePlay(): void {
    if (this.playing()) {
      this.stopPlayback();
      return;
    }
    if (this.step() >= this.maxStep()) {
      this.step.set(0);
    }
    this.playing.set(true);
    this.timer = setInterval(() => {
      if (this.step() >= this.maxStep()) {
        this.stopPlayback();
        return;
      }
      this.step.update((value) => value + 1);
    }, 600);
  }

  private stopPlayback(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.playing.set(false);
  }
}
