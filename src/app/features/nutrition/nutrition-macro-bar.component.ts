import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NuMacroSplit } from '@core';
import { TranslatePipe } from '@shared';

/**
 * Energy distribution of proteins, carbohydrates and fats as a stacked bar, with the legend of the actual share against the target (the numbers carry
 * the information, the colours only help to tell the three parts apart).
 */
@Component({
  selector: 'app-nutrition-macro-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, TranslatePipe],
  styleUrl: './nutrition.scss',
  template: `
    <div class="macro-bar" role="img" [attr.aria-label]="ariaLabel()" data-test="macro-bar">
      <span class="part proteins" [style.width.%]="split().proteins_pct"></span>
      <span class="part carbs" [style.width.%]="split().carbs_pct"></span>
      <span class="part fats" [style.width.%]="split().fats_pct"></span>
    </div>
    <div class="macro-legend">
      @for (part of parts(); track part.key) {
        <span [attr.data-test]="'macro-' + part.key">
          <strong>{{ part.labelKey | translate }}</strong>
          {{ part.actual | number: '1.0-1' }} %
          @if (part.target !== null) {
            <span class="hint"
              >({{ 'NUTRITION.PLAN.target' | translate }}
              {{ part.target | number: '1.0-1' }} %)</span
            >
          }
        </span>
      }
    </div>
  `,
})
export class NutritionMacroBarComponent {
  readonly split = input.required<NuMacroSplit>();
  readonly target = input<NuMacroSplit | null>(null);

  protected readonly parts = computed(() => [
    {
      key: 'proteins',
      labelKey: 'NUTRITION.PLAN.proteins',
      actual: this.split().proteins_pct,
      target: this.target()?.proteins_pct ?? null,
    },
    {
      key: 'carbs',
      labelKey: 'NUTRITION.PLAN.carbs',
      actual: this.split().carbs_pct,
      target: this.target()?.carbs_pct ?? null,
    },
    {
      key: 'fats',
      labelKey: 'NUTRITION.PLAN.fats',
      actual: this.split().fats_pct,
      target: this.target()?.fats_pct ?? null,
    },
  ]);

  protected readonly ariaLabel = computed(
    () =>
      `${this.split().proteins_pct} % / ${this.split().carbs_pct} % / ${this.split().fats_pct} %`,
  );
}
