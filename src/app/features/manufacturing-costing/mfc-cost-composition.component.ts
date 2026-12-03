import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { TranslatePipe } from '@shared';
import { compositionOf, MFC_BUCKET_COLORS, MfcCostParts } from './manufacturing-costing.util';

/**
 * Stacked bar with the composition of a standard unit cost: material, direct labor, machine, subcontracting and overhead surcharge. The co / by-product
 * credit is shown apart, it lowers the net cost.
 */
@Component({
  selector: 'app-mfc-cost-composition',
  imports: [DecimalPipe, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mfc-composition" data-testid="mfc-composition">
      <div class="bar" role="img" [attr.aria-label]="label()">
        @for (segment of composition().segments; track segment.key) {
          @if (segment.percent > 0) {
            <span
              class="segment"
              [style.width.%]="segment.percent"
              [style.background]="colors[segment.key]"
              [attr.data-testid]="'mfc-segment-' + segment.key"
              [title]="
                ('manufacturing.costing.bucket.' + segment.key | translate) +
                ': ' +
                segment.percent +
                '%'
              "
            ></span>
          }
        }
      </div>
      <ul class="legend">
        @for (segment of composition().segments; track segment.key) {
          <li>
            <span class="dot" [style.background]="colors[segment.key]"></span>
            {{ 'manufacturing.costing.bucket.' + segment.key | translate }}:
            {{ segment.value | number: '1.2-4' }} ({{ segment.percent | number: '1.0-1' }}%)
          </li>
        }
        <li data-testid="mfc-credit">
          {{ 'manufacturing.costing.rollup.col.credit' | translate }}:
          {{ composition().credit | number: '1.2-4' }}
        </li>
        <li class="net" data-testid="mfc-net">
          {{ 'manufacturing.costing.rollup.col.total' | translate }}:
          {{ composition().net | number: '1.2-4' }}
        </li>
      </ul>
    </div>
  `,
  styles: [
    `
      .bar {
        display: flex;
        height: 24px;
        border-radius: 4px;
        overflow: hidden;
        background: rgba(0, 0, 0, 0.06);
      }
      .segment {
        display: block;
        height: 100%;
      }
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 20px;
        list-style: none;
        margin: 8px 0 0;
        padding: 0;
        font-size: 12px;
      }
      .dot {
        display: inline-block;
        width: 10px;
        height: 10px;
        border-radius: 2px;
        margin-right: 4px;
      }
      .net {
        font-weight: 600;
      }
    `,
  ],
})
export class MfcCostCompositionComponent {
  readonly parts = input.required<MfcCostParts>();
  readonly label = input<string>('');

  protected readonly colors = MFC_BUCKET_COLORS;
  protected readonly composition = computed(() => compositionOf(this.parts()));
}
