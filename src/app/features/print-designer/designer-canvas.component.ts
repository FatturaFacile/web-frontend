import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { PdElement, PdElementType } from '@core';
import { TranslatePipe } from '@shared';
import { PdCanvasBridge } from './designer-bridge';
import {
  alignmentGuides,
  fitZoom,
  Guides,
  mmToPx,
  PX_PER_MM,
  rectOf,
  snap,
  zoneRect,
  ZOOM_LEVELS,
} from './designer-geometry';
import { PdDesignerStore } from './pd.stores';

/** What a palette item or a binding field carries while it is dragged onto the page. */
export interface PdDragPayload {
  type: PdElementType;
  binding?: string;
}

interface Interaction {
  id: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  origin: { x: number; y: number; width: number; height: number };
}

/** The millimetre accurate page: rulers, zoom, snap grid, alignment guides, protected zone overlays and the elements. */
@Component({
  selector: 'app-pd-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DragDropModule,
    FormsModule,
    NzButtonModule,
    NzSegmentedModule,
    NzSelectModule,
    TranslatePipe,
  ],
  styleUrl: './print-designer.scss',
  template: `
    <div class="pd-canvas-toolbar">
      <label for="pd-zoom">{{ 'PRINTD.UI.canvas.zoom' | translate }}</label>
      <nz-select
        id="pd-zoom"
        style="width: 140px"
        [ngModel]="zoomChoice()"
        (ngModelChange)="chooseZoom($event)"
      >
        @for (level of zoomLevels; track level) {
          <nz-option [nzValue]="'' + level" [nzLabel]="level + ' %'"></nz-option>
        }
        <nz-option nzValue="fit" [nzLabel]="'PRINTD.UI.canvas.fitWidth' | translate"></nz-option>
      </nz-select>
      <span class="pd-grid-label">{{ 'PRINTD.UI.canvas.snap' | translate }}</span>
      <nz-segmented
        [nzOptions]="snapOptions()"
        [ngModel]="snapIndex()"
        (ngModelChange)="snapIndex.set($event)"
      ></nz-segmented>
      <span class="pd-page-label">{{ page().width }} × {{ page().height }} mm</span>
      @if (store.placementRefusal(); as refusal) {
        <span class="pd-refusal" role="status">{{
          'PRINTD.UI.canvas.refusal_' + refusal | translate
        }}</span>
      }
    </div>

    <div class="pd-scroller" #scroller>
      <div
        class="pd-ruler pd-ruler-top"
        [style.width.px]="px(page().width)"
        [style.margin-left.px]="rulerSize"
      >
        @for (tick of ticksX(); track tick) {
          <span class="pd-tick" [style.left.px]="px(tick)">{{ tick }}</span>
        }
      </div>
      <div class="pd-row">
        <div class="pd-ruler pd-ruler-left" [style.height.px]="px(page().height)">
          @for (tick of ticksY(); track tick) {
            <span class="pd-tick" [style.top.px]="px(tick)">{{ tick }}</span>
          }
        </div>
        <div
          #pageEl
          class="pd-page"
          id="pd-canvas"
          cdkDropList
          cdkDropListSortingDisabled
          [cdkDropListConnectedTo]="['pd-palette', 'pd-fields']"
          (cdkDropListDropped)="handleDrop($event)"
          [style.width.px]="px(page().width)"
          [style.height.px]="px(page().height)"
          [style.background-size.px]="gridPx()"
          [class.pd-grid]="snapMm() > 0"
          (pointerdown)="onPagePointerDown($event)"
        >
          @for (element of elements(); track element.id) {
            <div
              class="pd-el"
              role="button"
              tabindex="0"
              [attr.data-id]="element.id"
              [class.pd-selected]="element.id === store.selectedId()"
              [class.pd-locked]="element.type === 'swiss_qr_bill'"
              [style.left.px]="px(element.x)"
              [style.top.px]="px(element.y)"
              [style.width.px]="px(element.width)"
              [style.height.px]="px(Math.max(element.height, 0.4))"
              [style.z-index]="element.z_index"
              [style.font-family]="element.style?.font_family ?? 'Arial'"
              [style.font-size.pt]="((element.style?.font_size_pt ?? 10) * zoom()) / 100"
              [style.font-weight]="element.style?.font_weight ?? 'normal'"
              [style.text-align]="element.style?.text_align ?? 'left'"
              [style.color]="element.style?.color ?? '#000'"
              (pointerdown)="startMove($event, element)"
              (keydown.delete)="store.removeElement(element.id)"
              (keydown.enter)="store.select(element.id)"
            >
              @if (element.type !== 'swiss_qr_bill') {
                <span class="pd-el-text">{{ labelOf(element) }}</span>
              }
              @if (element.type !== 'swiss_qr_bill' && element.id === store.selectedId()) {
                <span
                  class="pd-handle"
                  role="separator"
                  [attr.aria-label]="'PRINTD.UI.canvas.resize' | translate"
                  (pointerdown)="startResize($event, element)"
                ></span>
              }
            </div>
          }

          @for (zone of store.draft().zones; track zone.id) {
            @if (zone.is_locked) {
              <div
                class="pd-zone"
                [class.pd-zone-swiss]="zone.zone_type === 'swiss_qr_bill_bottom_105mm'"
                [attr.data-zone]="zone.zone_type"
                [style.left.px]="px(box(zone.zone_type).x)"
                [style.top.px]="px(box(zone.zone_type).y)"
                [style.width.px]="px(box(zone.zone_type).width)"
                [style.height.px]="px(box(zone.zone_type).height)"
              >
                <span class="pd-zone-badge">
                  <i class="fa-solid fa-lock" aria-hidden="true"></i>
                  {{ badgeKey(zone.zone_type) | translate }}
                </span>
                @if (zone.zone_type === 'swiss_qr_bill_bottom_105mm') {
                  <div class="pd-slip" [style.font-size.px]="px(2.6)">
                    @if (zone.perforation_scissors_line_enabled) {
                      <div class="pd-scissors-h" aria-hidden="true">✂</div>
                    }
                    <div class="pd-slip-receipt" [style.width.px]="px(62)">
                      <strong>{{ 'PRINTD.UI.qrbill.receipt' | translate }}</strong>
                      <span>{{ 'PRINTD.UI.qrbill.account' | translate }}</span>
                      <span>{{ 'PRINTD.UI.qrbill.payableBy' | translate }}</span>
                      <span
                        >{{ 'PRINTD.UI.qrbill.currency' | translate }} ·
                        {{ 'PRINTD.UI.qrbill.amount' | translate }}</span
                      >
                    </div>
                    @if (zone.perforation_scissors_line_enabled) {
                      <div class="pd-scissors-v" aria-hidden="true">✂</div>
                    }
                    <div class="pd-slip-payment" [style.width.px]="px(148)">
                      <strong>{{ 'PRINTD.UI.qrbill.paymentPart' | translate }}</strong>
                      <div class="pd-slip-qr" [style.width.px]="px(46)" [style.height.px]="px(46)">
                        <span
                          class="pd-slip-cross"
                          [style.width.px]="px(7)"
                          [style.height.px]="px(7)"
                          >+</span
                        >
                      </div>
                      <span>{{ 'PRINTD.UI.qrbill.reference' | translate }}</span>
                      <span>{{ 'PRINTD.UI.qrbill.additionalInformation' | translate }}</span>
                    </div>
                  </div>
                }
              </div>
            }
          }

          @if (bridge.hover(); as hover) {
            <div
              class="pd-hover"
              [class.pd-hover-bad]="!hover.ok"
              [style.left.px]="px(hover.x)"
              [style.top.px]="px(hover.y)"
              [style.width.px]="px(hover.width)"
              [style.height.px]="px(hover.height)"
            ></div>
          }

          @for (x of guides().vertical; track x) {
            <div class="pd-guide pd-guide-v" [style.left.px]="px(x)"></div>
          }
          @for (y of guides().horizontal; track y) {
            <div class="pd-guide pd-guide-h" [style.top.px]="px(y)"></div>
          }
        </div>
      </div>
    </div>
  `,
})
export class DesignerCanvasComponent implements OnInit {
  protected readonly store = inject(PdDesignerStore);
  protected readonly bridge = inject(PdCanvasBridge);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pageEl = viewChild<ElementRef<HTMLElement>>('pageEl');
  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');

  protected readonly Math = Math;
  protected readonly zoomLevels = ZOOM_LEVELS;
  protected readonly rulerSize = 24;
  readonly zoom = signal(100);
  protected readonly zoomChoice = signal('100');
  protected readonly snapIndex = signal(1);
  protected readonly guides = signal<Guides>({ vertical: [], horizontal: [] });
  protected readonly page = this.store.page;
  protected readonly elements = computed(() => this.store.draft().elements);
  protected readonly snapOptions = computed(() =>
    [0, 1, 5].map((step) => ({ label: step === 0 ? '—' : `${step} mm`, value: step })),
  );
  readonly snapMm = computed(() => [0, 1, 5][this.snapIndex()] ?? 0);
  protected readonly gridPx = computed(() => mmToPx(Math.max(this.snapMm(), 1), this.zoom()));
  protected readonly ticksX = computed(() => ticks(this.page().width));
  protected readonly ticksY = computed(() => ticks(this.page().height));

  private interaction: Interaction | null = null;
  private readonly onMove = (event: PointerEvent): void => this.handlePointerMove(event);
  private readonly onUp = (): void => this.endInteraction();

  ngOnInit(): void {
    this.bridge.register({
      pageRect: () => this.pageEl()?.nativeElement.getBoundingClientRect() ?? null,
      zoom: () => this.zoom(),
      grid: () => this.snapMm(),
      page: () => this.store.page(),
      locks: () => this.store.locks(),
    });
    this.destroyRef.onDestroy(() => this.endInteraction());
  }

  protected px(mm: number): number {
    return mmToPx(mm, this.zoom());
  }

  protected box(zone: Parameters<typeof zoneRect>[0]): ReturnType<typeof zoneRect> {
    return zoneRect(zone, this.page());
  }

  protected badgeKey(zone: string): string {
    if (zone === 'swiss_qr_bill_bottom_105mm') {
      return this.store.compliance().six_certified
        ? 'PRINTD.UI.zone.sixCertified'
        : 'PRINTD.UI.zone.sixPending';
    }
    return this.store.compliance().fattura_pa_compliant
      ? 'PRINTD.UI.zone.fatturaCompliant'
      : 'PRINTD.UI.zone.fatturaPending';
  }

  protected labelOf(element: PdElement): string {
    if (element.type === 'field') {
      return `{{${element.binding ?? ''}}}`;
    }
    if ((element.type === 'text' || element.type === 'rich_text') && element.content) {
      return element.content;
    }
    return `[${element.type}]`;
  }

  chooseZoom(choice: string): void {
    this.zoomChoice.set(choice);
    if (choice === 'fit') {
      const width = (this.scroller()?.nativeElement.clientWidth ?? 800) - this.rulerSize - 24;
      this.zoom.set(fitZoom(width, this.page().width));
    } else {
      this.zoom.set(Number(choice));
    }
  }

  /** Drop of a palette item or a binding field: converted to mm, snapped, refused inside a locked zone. */
  handleDrop(event: CdkDragDrop<unknown>): boolean {
    this.bridge.clear();
    const payload = event.item.data as PdDragPayload | undefined;
    if (payload === undefined) {
      return false;
    }
    const point = this.bridge.toMm(event.dropPoint.x, event.dropPoint.y);
    if (point === null) {
      return false;
    }
    return this.store.dropElement(payload.type, point.x, point.y, payload.binding);
  }

  protected onPagePointerDown(event: PointerEvent): void {
    if (event.target === this.pageEl()?.nativeElement) {
      this.store.select(null);
    }
  }

  startMove(event: PointerEvent, element: PdElement): void {
    event.stopPropagation();
    this.store.select(element.id);
    if (element.type === 'swiss_qr_bill') {
      return;
    }
    this.begin(event, element, 'move');
  }

  startResize(event: PointerEvent, element: PdElement): void {
    event.stopPropagation();
    this.begin(event, element, 'resize');
  }

  private begin(event: PointerEvent, element: PdElement, mode: Interaction['mode']): void {
    this.interaction = {
      id: element.id,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      origin: rectOf(element),
    };
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
  }

  /** Applies a pointer displacement (client px) to the interaction in progress; public so the behaviour can be driven in tests. */
  handlePointerMove(event: { clientX: number; clientY: number }): void {
    const current = this.interaction;
    if (current === null) {
      return;
    }
    const dx = (event.clientX - current.startX) / (PX_PER_MM * (this.zoom() / 100));
    const dy = (event.clientY - current.startY) / (PX_PER_MM * (this.zoom() / 100));
    const step = this.snapMm();
    if (current.mode === 'move') {
      this.store.moveElement(
        current.id,
        snap(current.origin.x + dx, step),
        snap(current.origin.y + dy, step),
      );
    } else {
      this.store.resizeElement(
        current.id,
        snap(current.origin.width + dx, step),
        snap(current.origin.height + dy, step),
      );
    }
    const moved = this.store.draft().elements.find((el) => el.id === current.id);
    if (moved !== undefined) {
      this.guides.set(
        alignmentGuides(
          rectOf(moved),
          this.store
            .draft()
            .elements.filter((el) => el.id !== current.id)
            .map(rectOf),
        ),
      );
    }
  }

  private endInteraction(): void {
    this.interaction = null;
    this.guides.set({ vertical: [], horizontal: [] });
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
  }

  /** Test hook: the host element of the canvas. */
  get nativeElement(): HTMLElement {
    return this.host.nativeElement;
  }
}

function ticks(length: number): number[] {
  const result: number[] = [];
  for (let value = 0; value <= length; value += 10) {
    result.push(value);
  }
  return result;
}
