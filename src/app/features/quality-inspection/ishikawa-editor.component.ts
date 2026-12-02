import { Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { QI_FISHBONE_CATEGORIES, QiFishboneCategory } from '@core';
import { TranslatePipe } from '@shared';
import { addCause, fishboneLayout, removeCause } from './quality-inspection.util';

/**
 * The 6M Ishikawa (fishbone) editor of D4: man, machine, material, method, measurement and mother nature, each with its
 * causes (add and remove), and the SVG fishbone preview of the diagram.
 */
@Component({
  selector: 'app-qi-ishikawa',
  imports: [FormsModule, NzButtonModule, NzInputModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    <div class="form-grid">
      @for (category of categories; track category) {
        <div [attr.data-test]="'category-' + category">
          <strong>{{ 'QI.V.' + category | translate }}</strong>
          <ul class="cause-list">
            @for (cause of ishikawa()[category]; track $index; let index = $index) {
              <li data-test="cause">
                <span>{{ cause }}</span>
                @if (!readonly()) {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="text"
                    nzDanger
                    type="button"
                    data-test="remove-cause"
                    [attr.aria-label]="'QI.A.remove' | translate"
                    (click)="remove(category, index)"
                  >
                    ✕
                  </button>
                }
              </li>
            }
          </ul>
          @if (!readonly()) {
            <div class="toolbar">
              <label class="field wide" [attr.for]="'qi-cause-' + category">
                <span class="muted">{{ 'QI.F.new_cause' | translate }}</span>
                <input
                  nz-input
                  maxlength="300"
                  data-test="cause-input"
                  [id]="'qi-cause-' + category"
                  [ngModel]="drafts()[category]"
                  (ngModelChange)="setDraft(category, $event)"
                  (keyup.enter)="add(category)"
                />
              </label>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="add-cause"
                (click)="add(category)"
              >
                {{ 'QI.A.add_cause' | translate }}
              </button>
            </div>
          }
        </div>
      }
    </div>

    <svg
      class="fishbone"
      data-test="fishbone"
      [attr.viewBox]="'0 0 ' + layout().width + ' ' + layout().height"
      role="img"
      [attr.aria-label]="'QI.S.fishbone' | translate"
    >
      <line
        class="spine"
        [attr.x1]="layout().spineStartX"
        [attr.x2]="layout().spineEndX"
        [attr.y1]="layout().spineY"
        [attr.y2]="layout().spineY"
      />
      <rect
        class="head"
        [attr.x]="layout().spineEndX"
        [attr.y]="layout().spineY - 24"
        width="130"
        height="48"
        rx="8"
      />
      <text class="category" [attr.x]="layout().spineEndX + 8" [attr.y]="layout().spineY + 5">
        {{ 'QI.F.problem' | translate }}
      </text>
      @for (bone of layout().bones; track bone.category) {
        <line
          class="bone"
          [attr.x1]="bone.outerX"
          [attr.y1]="bone.outerY"
          [attr.x2]="bone.spineX"
          [attr.y2]="bone.spineY"
        />
        <text class="category" [attr.x]="bone.labelX" [attr.y]="bone.labelY">
          {{ 'QI.V.' + bone.category | translate }}
        </text>
        @for (cause of bone.causes; track $index) {
          <line
            class="bone"
            [attr.x1]="cause.anchorX - 24"
            [attr.y1]="cause.anchorY"
            [attr.x2]="cause.anchorX"
            [attr.y2]="cause.anchorY"
          />
          <text
            class="cause"
            text-anchor="end"
            [attr.x]="cause.anchorX - 28"
            [attr.y]="cause.anchorY + 4"
          >
            {{ shorten(cause.text) }}
          </text>
        }
      }
    </svg>
  `,
})
export class IshikawaEditorComponent {
  readonly ishikawa = model.required<Record<QiFishboneCategory, string[]>>();
  readonly readonly = input(false);

  protected readonly categories = QI_FISHBONE_CATEGORIES;
  protected readonly drafts = signal<Record<QiFishboneCategory, string>>({
    man: '',
    machine: '',
    material: '',
    method: '',
    measurement: '',
    mother_nature: '',
  });
  protected readonly layout = computed(() => fishboneLayout(this.ishikawa()));

  protected setDraft(category: QiFishboneCategory, text: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [category]: text }));
  }

  protected add(category: QiFishboneCategory): void {
    const text = this.drafts()[category];
    if (text.trim() === '') {
      return;
    }
    this.ishikawa.set(addCause(this.ishikawa(), category, text));
    this.setDraft(category, '');
  }

  protected remove(category: QiFishboneCategory, index: number): void {
    this.ishikawa.set(removeCause(this.ishikawa(), category, index));
  }

  /** The label of a cause on the diagram: long causes are cut so they do not run over the neighbouring bone. */
  protected shorten(text: string): string {
    return text.length > 28 ? `${text.slice(0, 27)}…` : text;
  }
}
