import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { EQ_LIMBS, EqLimb, EqSilhouette } from '@core';
import { TranslatePipe } from '@shared';
import {
  EQ_AAEP_GRADES,
  EQ_HORSE_BODY_PATH,
  EQ_HORSE_TAIL_PATH,
  EQ_LIMB_AREAS,
  markerCount,
  normalizeSilhouette,
  placeMarker,
  removeMarker,
  SILHOUETTE_TOOLS,
  SilhouetteTool,
} from './equine.util';

/**
 * Interactive FEI silhouette: a horse outline with the four limbs. A click places the marker of the selected tool (whorl, sock,
 * scar) at its coordinates (0..100 viewBox space); socks belong to the nearest limb. The AAEP lameness grade (0-5) is set per limb.
 * The component edits the `fei_silhouette_markings` object and emits the whole updated object.
 */
@Component({
  selector: 'app-equine-silhouette',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzRadioModule,
    TranslatePipe,
  ],
  styleUrl: './equine.scss',
  template: `
    <div class="silhouette" data-test="silhouette">
      @if (!readOnly()) {
        <div class="toolbar">
          <nz-radio-group
            data-test="tool"
            [ngModel]="tool()"
            (ngModelChange)="tool.set($event)"
            nzButtonStyle="solid"
          >
            @for (option of tools; track option) {
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button [nzValue]="option">{{
                'EQUINE.UI.silhouette.tool.' + option | translate
              }}</label>
            }
          </nz-radio-group>
          <label class="field" for="eq-marker-note">
            <span>{{ 'EQUINE.UI.silhouette.note' | translate }}</span>
            <input
              nz-input
              id="eq-marker-note"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            />
          </label>
        </div>
        <p class="hint">{{ 'EQUINE.UI.silhouette.hint' | translate }}</p>
      }

      <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events -->
      <svg
        class="silhouette-canvas"
        viewBox="0 0 100 100"
        role="img"
        data-test="silhouette-canvas"
        [attr.aria-label]="'EQUINE.UI.silhouette.ariaLabel' | translate"
        (click)="onCanvasClick($event)"
      >
        <path class="horse-body" [attr.d]="bodyPath"></path>
        <path class="horse-tail" [attr.d]="tailPath"></path>
        @for (limb of limbs; track limb) {
          <rect
            class="horse-limb"
            [class.lame]="(silhouette().lameness[limb] ?? 0) > 0"
            [attr.data-limb]="limb"
            [attr.x]="areas[limb].x"
            [attr.y]="areas[limb].y"
            [attr.width]="areas[limb].width"
            [attr.height]="areas[limb].height"
            rx="1.5"
          ></rect>
          <text
            class="limb-label"
            [attr.x]="areas[limb].x + areas[limb].width / 2"
            [attr.y]="areas[limb].y + areas[limb].height + 5"
            text-anchor="middle"
          >
            {{ limb }}
          </text>
        }
        @for (mark of silhouette().whorls; track $index) {
          <circle
            class="mark-whorl"
            data-test="mark-whorl"
            [attr.cx]="mark.x"
            [attr.cy]="mark.y"
            r="1.8"
          ></circle>
        }
        @for (mark of silhouette().socks; track $index) {
          <rect
            class="mark-sock"
            data-test="mark-sock"
            [attr.x]="mark.x - 2"
            [attr.y]="mark.y - 1.2"
            width="4"
            height="2.4"
          ></rect>
        }
        @for (mark of silhouette().scars; track $index) {
          <g class="mark-scar" data-test="mark-scar">
            <line
              [attr.x1]="mark.x - 1.6"
              [attr.y1]="mark.y - 1.6"
              [attr.x2]="mark.x + 1.6"
              [attr.y2]="mark.y + 1.6"
            ></line>
            <line
              [attr.x1]="mark.x - 1.6"
              [attr.y1]="mark.y + 1.6"
              [attr.x2]="mark.x + 1.6"
              [attr.y2]="mark.y - 1.6"
            ></line>
          </g>
        }
      </svg>

      <h4 class="section-title">{{ 'EQUINE.UI.silhouette.lameness' | translate }}</h4>
      <div class="form-grid" data-test="lameness">
        @for (limb of limbs; track limb) {
          <label class="field" [attr.for]="'eq-lameness-' + limb">
            <span>{{ 'EQUINE.V.' + limb | translate }} · AAEP</span>
            <nz-input-number
              [nzId]="'eq-lameness-' + limb"
              [nzMin]="0"
              [nzMax]="5"
              [nzStep]="1"
              [nzDisabled]="readOnly()"
              [ngModel]="silhouette().lameness[limb]"
              (ngModelChange)="setLameness(limb, $event)"
            ></nz-input-number>
          </label>
        }
      </div>

      <h4 class="section-title">{{ 'EQUINE.UI.silhouette.markers' | translate }}</h4>
      @if (total() === 0) {
        <p class="hint">{{ 'EQUINE.UI.silhouette.noMarkers' | translate }}</p>
      }
      <ul class="plain-list" data-test="marker-list">
        @for (mark of silhouette().whorls; track $index) {
          <li>
            {{ 'EQUINE.UI.silhouette.tool.whorl' | translate }} ({{ mark.x }}, {{ mark.y }})
            {{ mark.note }}
            @if (!readOnly()) {
              <button
                nz-button
                type="button"
                nzSize="small"
                nzType="link"
                (click)="remove('whorl', $index)"
              >
                {{ 'EQUINE.UI.action.remove' | translate }}
              </button>
            }
          </li>
        }
        @for (mark of silhouette().socks; track $index) {
          <li>
            {{ 'EQUINE.UI.silhouette.tool.sock' | translate }} {{ mark.limb }} ({{ mark.x }},
            {{ mark.y }})
            {{ mark.note }}
            @if (!readOnly()) {
              <button
                nz-button
                type="button"
                nzSize="small"
                nzType="link"
                (click)="remove('sock', $index)"
              >
                {{ 'EQUINE.UI.action.remove' | translate }}
              </button>
            }
          </li>
        }
        @for (mark of silhouette().scars; track $index) {
          <li>
            {{ 'EQUINE.UI.silhouette.tool.scar' | translate }} ({{ mark.x }}, {{ mark.y }})
            {{ mark.note }}
            @if (!readOnly()) {
              <button
                nz-button
                type="button"
                nzSize="small"
                nzType="link"
                (click)="remove('scar', $index)"
              >
                {{ 'EQUINE.UI.action.remove' | translate }}
              </button>
            }
          </li>
        }
      </ul>
    </div>
  `,
})
export class EquineSilhouetteComponent {
  /** The `fei_silhouette_markings` object being edited. */
  readonly value = model<EqSilhouette | null>(null);
  readonly readOnly = input(false);

  protected readonly tools = SILHOUETTE_TOOLS;
  protected readonly limbs = EQ_LIMBS;
  protected readonly areas = EQ_LIMB_AREAS;
  protected readonly grades = EQ_AAEP_GRADES;
  protected readonly bodyPath = EQ_HORSE_BODY_PATH;
  protected readonly tailPath = EQ_HORSE_TAIL_PATH;
  protected readonly tool = signal<SilhouetteTool>('whorl');
  protected readonly note = signal('');

  protected readonly silhouette = computed(() => normalizeSilhouette(this.value()));
  protected readonly total = computed(() => markerCount(this.silhouette()));

  /** Converts the click position to the 0..100 space of the viewBox and places the marker of the selected tool. */
  protected onCanvasClick(event: MouseEvent): void {
    if (this.readOnly()) {
      return;
    }
    const target = event.currentTarget as SVGSVGElement;
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    this.place(
      ((event.clientX - rect.left) / rect.width) * 100,
      ((event.clientY - rect.top) / rect.height) * 100,
    );
  }

  /** Places a marker at a point of the silhouette space. */
  protected place(x: number, y: number): void {
    this.value.set(placeMarker(this.silhouette(), this.tool(), x, y, this.note().trim()));
  }

  protected remove(tool: SilhouetteTool, index: number): void {
    this.value.set(removeMarker(this.silhouette(), tool, index));
  }

  protected setLameness(limb: EqLimb, grade: number | null): void {
    const current = this.silhouette();
    this.value.set({ ...current, lameness: { ...current.lameness, [limb]: grade } });
  }
}
