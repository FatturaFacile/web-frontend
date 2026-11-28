import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ER_CHECK_POINTS, ER_CHECK_RESULTS, ErCheckPoint, ErCheckResult, ErChecklistResults } from '@core';
import { TranslatePipe } from '@shared';
import { fillChecklist, missingPoints } from './electronics-repair.util';

/**
 * The 20 point diagnostic checklist as a matrix of fast toggle buttons (OK / Fail / N/A per point), with an "all OK" shortcut and the count
 * of points still without an answer. Used at intake and for the post repair exit check. Every label comes from the seeded dictionary.
 */
@Component({
  selector: 'app-repair-checklist',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, NzTagModule, TranslatePipe],
  styles: `
    .matrix {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 6px 16px;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 0;
      border-bottom: 1px solid rgba(0, 0, 0, 0.06);
    }
    .row.failed {
      background: rgba(255, 77, 79, 0.08);
    }
    .buttons {
      display: inline-flex;
      gap: 4px;
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
    }
  `,
  template: `
    <div class="toolbar">
      <button nz-button nzSize="small" type="button" data-test="check-all-ok" [disabled]="disabled()" (click)="setAll('ok')">
        {{ 'erepair.checklist.allOk' | translate }}
      </button>
      <button nz-button nzSize="small" type="button" data-test="check-reset" [disabled]="disabled()" (click)="reset()">
        {{ 'erepair.checklist.reset' | translate }}
      </button>
      <nz-tag [nzColor]="missing() === 0 ? 'success' : 'warning'" data-test="check-missing">
        {{ 'erepair.checklist.missing' | translate: { count: missing() } }}
      </nz-tag>
    </div>
    <div class="matrix">
      @for (point of points; track point) {
        <div class="row" [class.failed]="results()[point] === 'fail'" [attr.data-test]="'check-' + point">
          <span>{{ 'erepair.check.' + point | translate }}</span>
          <span class="buttons">
            @for (result of outcomes; track result) {
              <button
                nz-button
                nzSize="small"
                type="button"
                [nzType]="results()[point] === result ? 'primary' : 'default'"
                [nzDanger]="results()[point] === result && result === 'fail'"
                [disabled]="disabled()"
                [attr.data-test]="'check-' + point + '-' + result"
                (click)="set(point, result)"
              >
                {{ 'erepair.result.' + result | translate }}
              </button>
            }
          </span>
        </div>
      }
    </div>
  `,
})
export class RepairChecklistComponent {
  /** Result per test point (two-way bindable). */
  readonly results = model<ErChecklistResults>({});
  readonly disabled = input(false);

  protected readonly points: readonly ErCheckPoint[] = ER_CHECK_POINTS;
  protected readonly outcomes: readonly ErCheckResult[] = ER_CHECK_RESULTS;
  protected readonly missing = computed(() => missingPoints(this.results()).length);

  set(point: ErCheckPoint, result: ErCheckResult): void {
    this.results.update((current) => ({ ...current, [point]: result }));
  }

  setAll(result: ErCheckResult): void {
    this.results.set(fillChecklist(result));
  }

  reset(): void {
    this.results.set({});
  }
}
