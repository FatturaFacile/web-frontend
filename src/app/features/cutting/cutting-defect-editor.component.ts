import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { CutDefectZone, CutPoint, CutRemnantLot } from '@core';
import { TranslatePipe } from '@shared';
import { rectFromCorners } from './cutting.util';

export const DEFECT_TYPES = ['knot', 'crack', 'vein', 'stain'] as const;

/**
 * Interactive defect zone editor of a slab (wood, marble, glass): drag a rectangle over the slab to map a knot, crack or vein as a bounding
 * box, click a zone to remove it. The zones are saved in the coordinates of the slab; the solvers keep the parts away from them.
 */
@Component({
  selector: 'app-cutting-defect-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzButtonModule, NzSelectModule, TranslatePipe],
  styleUrl: './cutting.scss',
  template: `
    <div class="defect-editor">
      <div class="toolbar">
        <label class="field" for="cut-defect-type">
          <span>{{ 'CUTTING.UI.defect.type' | translate }}</span>
          <nz-select nzId="cut-defect-type" [ngModel]="type()" (ngModelChange)="type.set($event)">
            @for (value of types; track value) {
              <nz-option
                [nzValue]="value"
                [nzLabel]="'CUTTING.UI.defect.type_' + value | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <span class="hint">{{ 'CUTTING.UI.defect.hint' | translate }}</span>
      </div>

      <svg
        #svg
        data-test="defect-svg"
        role="img"
        [attr.aria-label]="'CUTTING.UI.defect.aria' | translate"
        [attr.viewBox]="viewBox()"
        [style.aspect-ratio]="aspect()"
        (pointerdown)="start($event, svg)"
        (pointermove)="move($event, svg)"
        (pointerup)="finish($event, svg)"
      >
        <rect
          class="slab"
          x="0"
          y="0"
          [attr.width]="lot().length_mm"
          [attr.height]="height()"
        ></rect>
        @for (zone of zones(); track $index) {
          <rect
            class="zone"
            data-test="zone"
            tabindex="0"
            role="button"
            [attr.aria-label]="
              ('CUTTING.UI.defect.remove' | translate) +
              ' ' +
              ('CUTTING.UI.defect.type_' + (zone.type ?? 'knot') | translate)
            "
            [attr.x]="zone.x"
            [attr.y]="zone.y"
            [attr.width]="zone.width"
            [attr.height]="zone.height"
            (pointerdown)="$event.stopPropagation()"
            (click)="remove($index)"
            (keydown.enter)="remove($index)"
          ></rect>
        }
        @if (preview(); as box) {
          <rect
            class="draft"
            [attr.x]="box.x"
            [attr.y]="box.y"
            [attr.width]="box.width"
            [attr.height]="box.height"
          ></rect>
        }
      </svg>

      <div class="toolbar">
        <span class="hint" data-test="zone-count"
          >{{ zones().length }} {{ 'CUTTING.UI.defect.zones' | translate }}</span
        >
        <span class="spacer"></span>
        <button
          nz-button
          type="button"
          data-test="clear-zones"
          [disabled]="zones().length === 0"
          (click)="zones.set([])"
        >
          {{ 'CUTTING.UI.defect.clear' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save-zones"
          [disabled]="busy()"
          (click)="saved.emit(zones())"
        >
          {{ 'CUTTING.UI.action.save' | translate }}
        </button>
      </div>
    </div>
  `,
})
export class CuttingDefectEditorComponent {
  readonly lot = input.required<CutRemnantLot>();
  readonly busy = input<boolean>(false);
  readonly saved = output<CutDefectZone[]>();

  protected readonly types = DEFECT_TYPES;
  protected readonly type = signal<string>('knot');
  protected readonly zones = signal<CutDefectZone[]>([]);
  protected readonly anchor = signal<CutPoint | null>(null);
  protected readonly pointer = signal<CutPoint | null>(null);

  protected readonly height = computed(() => Math.max(this.lot().width_mm, 1));
  protected readonly viewBox = computed(() => `0 0 ${this.lot().length_mm} ${this.height()}`);
  protected readonly aspect = computed(() => `${this.lot().length_mm} / ${this.height()}`);
  protected readonly preview = computed(() => {
    const a = this.anchor();
    const b = this.pointer();
    return a && b
      ? rectFromCorners(a, b, { length: this.lot().length_mm, width: this.height() }, 0.0001)
      : null;
  });

  constructor() {
    effect(() => this.zones.set((this.lot().defect_zones ?? []).map((zone) => ({ ...zone }))));
  }

  /** Pointer position in slab coordinates. */
  private toSlab(event: { clientX: number; clientY: number }, svg: Element): CutPoint {
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return [0, 0];
    }
    return [
      ((event.clientX - rect.left) / rect.width) * this.lot().length_mm,
      ((event.clientY - rect.top) / rect.height) * this.height(),
    ];
  }

  protected start(event: PointerEvent, svg: Element): void {
    const point = this.toSlab(event, svg);
    this.anchor.set(point);
    this.pointer.set(point);
    svg.setPointerCapture?.(event.pointerId);
  }

  protected move(event: PointerEvent, svg: Element): void {
    if (this.anchor()) {
      this.pointer.set(this.toSlab(event, svg));
    }
  }

  protected finish(event: PointerEvent, svg: Element): void {
    const anchor = this.anchor();
    if (!anchor) {
      return;
    }
    const zone = rectFromCorners(anchor, this.toSlab(event, svg), {
      length: this.lot().length_mm,
      width: this.height(),
    });
    this.anchor.set(null);
    this.pointer.set(null);
    if (zone) {
      this.zones.update((zones) => [...zones, { ...zone, type: this.type() }]);
    }
  }

  protected remove(index: number): void {
    this.zones.update((zones) => zones.filter((_, position) => position !== index));
  }
}
