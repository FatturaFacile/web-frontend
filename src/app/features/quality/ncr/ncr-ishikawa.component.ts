import { ChangeDetectionStrategy, Component, computed, inject, input, model } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { ISHIKAWA_CATEGORIES, IshikawaCategory, IshikawaContent, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { fishboneBones } from './ncr.util';

const WIDTH = 900;
const HEIGHT = 380;
const SPINE_Y = HEIGHT / 2;

/** Ishikawa (fishbone) editor: an interactive SVG of the 6M categories next to the structured cause form. */
@Component({
  selector: 'app-ncr-ishikawa',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule],
  template: `
    <svg
      class="fishbone"
      [attr.viewBox]="'0 0 ' + width + ' ' + height"
      role="img"
      [attr.aria-label]="'QUALITY_NCR.FISHBONE_ARIA' | translate"
    >
      <line class="spine" x1="30" [attr.y1]="spineY" [attr.x2]="width - 170" [attr.y2]="spineY" />
      <rect
        class="head"
        [attr.x]="width - 170"
        [attr.y]="spineY - 36"
        width="160"
        height="72"
        rx="10"
      />
      <text
        class="head-text"
        [attr.x]="width - 90"
        [attr.y]="spineY"
        text-anchor="middle"
        dominant-baseline="middle"
      >
        {{ headLabel() }}
      </text>
      @for (bone of bones(); track bone.category) {
        <line
          class="bone"
          [attr.x1]="bone.x"
          [attr.y1]="bone.top ? 50 : height - 50"
          [attr.x2]="bone.x + 60"
          [attr.y2]="spineY"
        />
        <text class="category" [attr.x]="bone.x - 20" [attr.y]="bone.top ? 36 : height - 28">
          {{ 'QUALITY_NCR.CATEGORY_' + bone.category.toUpperCase() | translate }}
        </text>
        @for (label of bone.labels; track $index) {
          <text
            [attr.x]="bone.x + 66"
            [attr.y]="bone.top ? 70 + $index * 18 : height - 70 - $index * 18"
          >
            {{ truncate(label) }}
          </text>
        }
      }
    </svg>

    <div class="cause-grid">
      @for (category of categories; track category) {
        <div class="cause-block">
          <strong>{{ 'QUALITY_NCR.CATEGORY_' + category.toUpperCase() | translate }}</strong>
          @for (cause of content().categories[category]; track $index; let causeIndex = $index) {
            <div>
              <div class="toolbar">
                <input
                  nz-input
                  [disabled]="readonly()"
                  [ngModel]="cause.text"
                  (ngModelChange)="setCause(category, causeIndex, { text: $event })"
                  [placeholder]="'QUALITY_NCR.CAUSE' | translate"
                  maxlength="500"
                />
                @if (!readonly()) {
                  <button
                    nz-button
                    nzType="text"
                    nzDanger
                    type="button"
                    (click)="removeCause(category, causeIndex)"
                  >
                    {{ 'QUALITY_NCR.REMOVE' | translate }}
                  </button>
                }
              </div>
              @for (sub of cause.sub_causes; track $index; let subIndex = $index) {
                <div class="toolbar sub">
                  <input
                    nz-input
                    [disabled]="readonly()"
                    [ngModel]="sub"
                    (ngModelChange)="setSub(category, causeIndex, subIndex, $event)"
                    [placeholder]="'QUALITY_NCR.SUB_CAUSE' | translate"
                    maxlength="500"
                  />
                  @if (!readonly()) {
                    <button
                      nz-button
                      nzType="text"
                      nzDanger
                      type="button"
                      (click)="removeSub(category, causeIndex, subIndex)"
                    >
                      {{ 'QUALITY_NCR.REMOVE' | translate }}
                    </button>
                  }
                </div>
              }
              @if (!readonly()) {
                <button
                  nz-button
                  nzType="link"
                  type="button"
                  (click)="addSub(category, causeIndex)"
                >
                  {{ 'QUALITY_NCR.ADD_SUB_CAUSE' | translate }}
                </button>
              }
            </div>
          }
          @if (!readonly()) {
            <button nz-button type="button" (click)="addCause(category)">
              {{ 'QUALITY_NCR.ADD_CAUSE' | translate }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class NcrIshikawaComponent {
  private readonly translateService = inject(TranslateService);

  readonly content = model.required<IshikawaContent>();
  readonly problem = input('');
  readonly readonly = input(false);

  readonly categories = ISHIKAWA_CATEGORIES;
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly spineY = SPINE_Y;
  readonly bones = computed(() => fishboneBones(this.content(), WIDTH));
  readonly headLabel = computed(() =>
    this.truncate(this.problem() || this.translateService.instant('QUALITY_NCR.EFFECT'), 22),
  );

  truncate(text: string, max = 34): string {
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
  }

  addCause(category: IshikawaCategory): void {
    this.mutate(category, (causes) => [...causes, { text: '', sub_causes: [] }]);
  }

  removeCause(category: IshikawaCategory, index: number): void {
    this.mutate(category, (causes) => causes.filter((_, position) => position !== index));
  }

  setCause(category: IshikawaCategory, index: number, change: { text: string }): void {
    this.mutate(category, (causes) =>
      causes.map((cause, position) => (position === index ? { ...cause, ...change } : cause)),
    );
  }

  addSub(category: IshikawaCategory, index: number): void {
    this.mutate(category, (causes) =>
      causes.map((cause, position) =>
        position === index ? { ...cause, sub_causes: [...cause.sub_causes, ''] } : cause,
      ),
    );
  }

  setSub(category: IshikawaCategory, index: number, subIndex: number, value: string): void {
    this.mutate(category, (causes) =>
      causes.map((cause, position) =>
        position === index
          ? {
              ...cause,
              sub_causes: cause.sub_causes.map((sub, at) => (at === subIndex ? value : sub)),
            }
          : cause,
      ),
    );
  }

  removeSub(category: IshikawaCategory, index: number, subIndex: number): void {
    this.mutate(category, (causes) =>
      causes.map((cause, position) =>
        position === index
          ? { ...cause, sub_causes: cause.sub_causes.filter((_, at) => at !== subIndex) }
          : cause,
      ),
    );
  }

  private mutate(
    category: IshikawaCategory,
    change: (
      causes: IshikawaContent['categories'][IshikawaCategory],
    ) => IshikawaContent['categories'][IshikawaCategory],
  ): void {
    this.content.update((current) => ({
      categories: { ...current.categories, [category]: change(current.categories[category] ?? []) },
    }));
  }
}
