import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { BeTrace, BeTraceBatch } from '@core';
import { TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { warningKey } from './beekeeping.util';

/**
 * Interactive HACCP traceability tree. Forward: apiary → harvest → extraction batch → jar lots. Backward: jar lot → batch →
 * harvests with their apiaries → the last veterinary treatments before each harvest (and whether the withdrawal was respected).
 * Built from nested `<details>` so it opens and closes with the keyboard and without scripts.
 */
@Component({
  selector: 'app-bee-trace-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, NzTagModule, TranslatePipe],
  styles: [
    BEEKEEPING_STYLES,
    `
      details {
        margin: 4px 0 4px 18px;
        padding-left: 8px;
        border-left: 2px solid #f59e0b;
      }
      summary {
        cursor: pointer;
        padding: 4px 0;
      }
      .leaf {
        margin-left: 18px;
      }
    `,
  ],
  template: `
    @if (trace(); as tree) {
      @if (tree.direction === 'backward' && tree.jar_lot) {
        <details open>
          <summary>
            <strong>{{ 'beekeeping.trace.jarLot' | translate }}</strong>
            {{ tree.jar_lot.jar_lot_code }} · {{ tree.jar_lot.jar_format_g }} g ×
            {{ tree.jar_lot.jars_count }} · {{ 'beekeeping.field.bestBefore' | translate }}
            {{ tree.jar_lot.best_before }}
          </summary>
          @if (tree.batch; as batch) {
            <ng-container
              *ngTemplateOutlet="batchNode; context: { $implicit: batch }"
            ></ng-container>
          }
        </details>
      } @else {
        @if (tree.apiary; as apiary) {
          <p>
            <strong>{{ 'beekeeping.trace.apiary' | translate }}</strong> {{ apiary.code }} —
            {{ apiary.name }}
          </p>
        }
        @for (batch of tree.batches ?? []; track batch.id) {
          <ng-container *ngTemplateOutlet="batchNode; context: { $implicit: batch }"></ng-container>
        } @empty {
          <p class="leaf">{{ 'beekeeping.trace.noBatches' | translate }}</p>
        }
      }
    }

    <ng-template #batchNode let-batch>
      <details open>
        <summary>
          <strong>{{ 'beekeeping.trace.batch' | translate }}</strong> {{ batch.lot_code }} ·
          {{ 'beekeeping.origin.' + batch.botanical_origin | translate }} ·
          {{ batch.extracted_kg }} kg ·
          {{ batch.extracted_on }}
          @if (batch.tank_code) {
            · {{ batch.tank_code }}
          }
          @for (code of batch.quality_warnings; track code) {
            <nz-tag nzColor="orange">{{ warningKey(code) | translate }}</nz-tag>
          }
        </summary>
        @for (intake of batch.intakes; track intake.id) {
          <details>
            <summary>
              <strong>{{ 'beekeeping.trace.intake' | translate }}</strong>
              {{ intake.harvested_on }} · {{ intake.supers_count }}
              {{ 'beekeeping.field.supers' | translate }} · {{ intake.net_weight_kg }} kg
              @if (intake.apiary; as apiary) {
                · {{ apiary.code }} {{ apiary.name }}
              }
            </summary>
            @for (treatment of intake.last_treatments ?? []; track treatment.id) {
              <div class="leaf">
                {{ treatment.treatment_date }} ·
                {{ 'beekeeping.treatmentProduct.' + treatment.product | translate }}
                @if (treatment.drug_batch) {
                  · {{ treatment.drug_batch }}
                }
                · {{ 'beekeeping.column.withdrawalEnd' | translate }}
                {{ treatment.withdrawal_end_date }}
                <nz-tag [nzColor]="treatment.withdrawal_respected ? 'green' : 'red'">
                  {{
                    (treatment.withdrawal_respected
                      ? 'beekeeping.trace.withdrawalRespected'
                      : 'beekeeping.trace.withdrawalViolated'
                    ) | translate
                  }}
                </nz-tag>
              </div>
            }
          </details>
        }
        @for (lot of batch.jar_lots; track lot.id) {
          <div class="leaf">
            <strong>{{ 'beekeeping.trace.jarLot' | translate }}</strong> {{ lot.jar_lot_code }} ·
            {{ lot.jar_format_g }} g × {{ lot.jars_count }} ·
            {{ 'beekeeping.field.bestBefore' | translate }} {{ lot.best_before }}
          </div>
        }
      </details>
    </ng-template>
  `,
})
export class TraceTreeComponent {
  readonly trace = input<BeTrace | null>(null);
  readonly warningKey = warningKey;

  /** Kept for the specs: the batches a tree shows, whatever its direction. */
  batchesOf(trace: BeTrace): BeTraceBatch[] {
    return trace.batch ? [trace.batch] : (trace.batches ?? []);
  }
}
