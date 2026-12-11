import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EsigSignatureBox } from '@core/models/electronic-signature.model';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { DocumentPageRenderer } from '../ocr-inbox/document-page-renderer.service';
import {
  clampZoom,
  moveBox,
  nextUnplacedSigner,
  normalizeBox,
  placeBoxAt,
  pointToFraction,
  resizeBoxByDelta,
  signerColor,
  ZOOM_STEP,
} from './e-signature.util';

/** A signer of the placer: the box is null until the signer has been placed on the document. */
export interface PlacerSigner {
  id: string;
  label: string;
  box: EsigSignatureBox | null;
}

/** A change of the box of one signer; a null box removes it. */
export interface PlacerBoxChange {
  id: string;
  box: EsigSignatureBox | null;
}

interface PlacedBox {
  id: string;
  label: string;
  color: string;
  box: EsigSignatureBox;
  active: boolean;
}

type DragMode = 'move' | 'resize';

/**
 * Visual placer of the signature boxes: the pages of the PDF (pdf.js through the shared page renderer) with page navigation and
 * zoom, one colour-coded box per signer. A click on the page puts the box of the selected signer there, a box can be dragged,
 * resized from its corner and moved with the arrow keys. Coordinates are fractions of the page (0..1, origin at the top left,
 * page >= 1), the frame the API stores: width 0.05..1 and height 0.03..1.
 */
@Component({
  selector: 'app-esig-pdf-placer',
  imports: [NzButtonModule, NzSpinModule, NzTagModule, TranslatePipe],
  providers: [DocumentPageRenderer],
  template: `
    <div class="bar">
      <button
        nz-button
        nzSize="small"
        type="button"
        [disabled]="page() <= 1"
        [attr.aria-label]="'signatures.viewer.previous' | translate"
        (click)="goTo(page() - 1)"
      >
        ‹
      </button>
      <span class="page" aria-live="polite">
        {{ 'signatures.viewer.page' | translate: { page: page(), pages: pages() } }}
      </span>
      <button
        nz-button
        nzSize="small"
        type="button"
        [disabled]="page() >= pages()"
        [attr.aria-label]="'signatures.viewer.next' | translate"
        (click)="goTo(page() + 1)"
      >
        ›
      </button>
      <span class="spacer"></span>
      <button
        nz-button
        nzSize="small"
        type="button"
        [disabled]="zoom() <= minZoom"
        [attr.aria-label]="'signatures.placer.zoomOut' | translate"
        (click)="zoomBy(-step)"
      >
        −
      </button>
      <span class="zoom" aria-live="polite">{{
        'signatures.placer.zoomLevel' | translate: { zoom: zoom() }
      }}</span>
      <button
        nz-button
        nzSize="small"
        type="button"
        [disabled]="zoom() >= maxZoom"
        [attr.aria-label]="'signatures.placer.zoomIn' | translate"
        (click)="zoomBy(step)"
      >
        +
      </button>
    </div>

    <div class="layout">
      <nz-spin [nzSpinning]="loading()">
        <div class="scroller">
          <div
            #stage
            class="stage"
            [style.width.px]="size().width"
            [style.height.px]="size().height"
            role="button"
            tabindex="0"
            [attr.aria-label]="'signatures.wizard.placementHint' | translate"
            (click)="onStageClick($event)"
            (keydown.enter)="onStageKey($event)"
          >
            <canvas #canvas></canvas>
            @for (item of visibleBoxes(); track item.id) {
              <div
                class="box"
                [class.active]="item.active"
                [style.--box-color]="item.color"
                [style.left.%]="item.box.x * 100"
                [style.top.%]="item.box.y * 100"
                [style.width.%]="item.box.width * 100"
                [style.height.%]="item.box.height * 100"
                [attr.data-box]="item.id"
                role="button"
                tabindex="0"
                [attr.aria-label]="item.label"
                (pointerdown)="startDrag($event, item, 'move')"
                (keydown)="onBoxKey($event, item)"
              >
                <span class="label">{{ item.label }}</span>
                <span
                  class="handle"
                  [attr.data-handle]="item.id"
                  [attr.aria-label]="'signatures.placer.resize' | translate"
                  (pointerdown)="startDrag($event, item, 'resize')"
                ></span>
              </div>
            }
          </div>
        </div>
      </nz-spin>

      <ul class="legend" [attr.aria-label]="'signatures.placer.legend' | translate">
        @for (signer of signers(); track signer.id; let index = $index) {
          <li class="legend-item" [class.selected]="signer.id === activeId()">
            <button
              type="button"
              class="pick"
              [attr.aria-pressed]="signer.id === activeId()"
              (click)="select(signer.id)"
            >
              <span class="swatch" [style.background]="colorOf(index)"></span>
              <span class="name">{{ signer.label }}</span>
            </button>
            @if (signer.box; as box) {
              <nz-tag nzColor="green">{{
                'signatures.wizard.page' | translate: { page: box.page }
              }}</nz-tag>
              <button nz-button nzSize="small" nzDanger type="button" (click)="remove(signer.id)">
                {{ 'signatures.action.remove' | translate }}
              </button>
            } @else {
              <nz-tag>{{ 'signatures.wizard.notPlaced' | translate }}</nz-tag>
            }
          </li>
        }
      </ul>
    </div>
    @if (failed()) {
      <p class="error" role="alert">{{ 'signatures.viewer.failed' | translate }}</p>
    }
  `,
  styles: `
    .bar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }

    .spacer {
      flex: 1;
    }

    .layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 220px;
      gap: 16px;
    }

    .scroller {
      max-height: 70vh;
      overflow: auto;
      background: var(--ant-color-fill-tertiary, #f0f0f0);
      padding: 12px;
      text-align: center;
    }

    .stage {
      position: relative;
      display: inline-block;
      background: #fff;
      box-shadow: 0 1px 6px rgb(0 0 0 / 25%);
      touch-action: none;
      cursor: crosshair;
    }

    canvas {
      display: block;
    }

    .box {
      position: absolute;
      box-sizing: border-box;
      border: 1.5px dashed var(--box-color);
      background: color-mix(in srgb, var(--box-color) 14%, transparent);
      cursor: move;
      overflow: hidden;
    }

    .box.active {
      border: 2px solid var(--box-color);
      background: color-mix(in srgb, var(--box-color) 26%, transparent);
    }

    .label {
      font-size: 11px;
      color: var(--box-color);
      padding: 2px 4px;
      display: block;
      pointer-events: none;
    }

    .handle {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 12px;
      height: 12px;
      background: var(--box-color);
      cursor: nwse-resize;
    }

    .legend {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .legend-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      padding: 4px;
      margin-bottom: 6px;
      border: 1px solid transparent;
      border-radius: 6px;
    }

    .legend-item.selected {
      border-color: var(--ant-color-primary, #1e407c);
    }

    .pick {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border: 0;
      background: none;
      padding: 0;
      cursor: pointer;
      color: inherit;
    }

    .swatch {
      width: 12px;
      height: 12px;
      border-radius: 3px;
      display: inline-block;
    }

    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class SignaturePdfPlacerComponent {
  private readonly renderer = inject(DocumentPageRenderer);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly stage = viewChild.required<ElementRef<HTMLDivElement>>('stage');

  readonly source = input<Blob | null>(null);
  readonly signers = input<readonly PlacerSigner[]>([]);
  /** The signer whose box a click on the page places. */
  readonly activeId = model<string | null>(null);

  /** A box was placed, moved, resized or removed. */
  readonly boxChange = output<PlacerBoxChange>();
  /** The number of pages once the document is loaded. */
  readonly loaded = output<number>();

  protected readonly minZoom = clampZoom(0);
  protected readonly maxZoom = clampZoom(10_000);
  protected readonly step = ZOOM_STEP;

  protected readonly page = signal(1);
  protected readonly pages = signal(0);
  protected readonly zoom = signal(100);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly size = signal({ width: 0, height: 0 });

  protected readonly visibleBoxes = computed<PlacedBox[]>(() =>
    this.signers().flatMap((signer, index) =>
      signer.box !== null && signer.box.page === this.page()
        ? [
            {
              id: signer.id,
              label: signer.label,
              color: signerColor(index),
              box: signer.box,
              active: signer.id === this.activeId(),
            },
          ]
        : [],
    ),
  );

  private objectUrl: string | null = null;

  constructor() {
    effect(() => {
      const blob = this.source();
      untracked(() => void this.open(blob));
    });
    inject(DestroyRef).onDestroy(() => this.dispose());
  }

  protected colorOf(index: number): string {
    return signerColor(index);
  }

  protected select(id: string): void {
    this.activeId.set(id);
  }

  protected remove(id: string): void {
    this.boxChange.emit({ id, box: null });
  }

  protected goTo(page: number): void {
    if (page < 1 || page > this.pages()) {
      return;
    }
    this.page.set(page);
    void this.draw();
  }

  protected zoomBy(delta: number): void {
    const zoom = clampZoom(this.zoom() + delta);
    if (zoom !== this.zoom()) {
      this.zoom.set(zoom);
      void this.draw();
    }
  }

  /** The keyboard way to place a box: Enter on the page puts it in the middle. */
  protected onStageKey(event: Event): void {
    if (event.target !== this.stage().nativeElement || this.size().width === 0) {
      return;
    }
    this.placeAt(0.5, 0.5);
  }

  protected onStageClick(event: MouseEvent): void {
    // A click that ends a drag or lands on a box does not place another one.
    if (this.size().width === 0 || (event.target as HTMLElement | null)?.closest('.box')) {
      return;
    }
    const point = pointToFraction(
      event.clientX,
      event.clientY,
      this.stage().nativeElement.getBoundingClientRect(),
    );
    this.placeAt(point.x, point.y);
  }

  /** Puts the box of the selected signer centred on a point of the current page, then selects the next signer without one. */
  protected placeAt(x: number, y: number): void {
    const id = this.activeId();
    const signer = this.signers().find((candidate) => candidate.id === id);
    if (id === null || signer === undefined) {
      return;
    }
    const box = placeBoxAt(signer.box, this.page(), x, y);
    this.boxChange.emit({ id, box });
    const after = this.signers().map((candidate) =>
      candidate.id === id ? { ...candidate, box } : candidate,
    );
    const next = nextUnplacedSigner(
      after.map((candidate) => ({ uid: candidate.id, signature_box: candidate.box })),
      id,
    );
    if (next !== null) {
      this.activeId.set(next);
    }
  }

  protected onBoxKey(event: KeyboardEvent, item: PlacedBox): void {
    const step = event.shiftKey ? 0.005 : 0.01;
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const delta = deltas[event.key];
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      this.remove(item.id);
    } else if (delta !== undefined) {
      event.preventDefault();
      this.activeId.set(item.id);
      this.boxChange.emit({
        id: item.id,
        box: event.altKey
          ? resizeBoxByDelta(item.box, delta[0], delta[1])
          : moveBox(item.box, delta[0], delta[1]),
      });
    }
  }

  protected startDrag(event: PointerEvent, item: PlacedBox, mode: DragMode): void {
    event.preventDefault();
    event.stopPropagation();
    this.activeId.set(item.id);

    const stage = this.stage().nativeElement;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const startX = event.clientX;
    const startY = event.clientY;
    let current = item.box;

    const onMove = (move: PointerEvent): void => {
      const dx = (move.clientX - startX) / rect.width;
      const dy = (move.clientY - startY) / rect.height;
      current = mode === 'move' ? moveBox(item.box, dx, dy) : resizeBoxByDelta(item.box, dx, dy);
      const element = stage.querySelector<HTMLElement>(`[data-box="${CSS.escape(item.id)}"]`);
      if (element !== null) {
        element.style.left = `${current.x * 100}%`;
        element.style.top = `${current.y * 100}%`;
        element.style.width = `${current.width * 100}%`;
        element.style.height = `${current.height * 100}%`;
      }
    };
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (current !== item.box) {
        this.boxChange.emit({ id: item.id, box: normalizeBox(current) });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  private async open(blob: Blob | null): Promise<void> {
    this.dispose();
    this.pages.set(0);
    this.page.set(1);
    this.failed.set(false);
    this.size.set({ width: 0, height: 0 });

    if (blob === null) {
      return;
    }

    this.loading.set(true);
    try {
      this.objectUrl = URL.createObjectURL(blob);
      const count = await this.renderer.load(this.objectUrl, blob.type || 'application/pdf');
      this.pages.set(count);
      this.loaded.emit(count);
      await this.draw();
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  private async draw(): Promise<void> {
    try {
      const size = await this.renderer.render(
        this.page(),
        this.zoom(),
        0,
        this.canvas().nativeElement,
      );
      this.size.set({ width: size.width, height: size.height });
    } catch {
      this.failed.set(true);
    }
  }

  private dispose(): void {
    this.renderer.destroy();
    if (this.objectUrl !== null) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
  }
}
