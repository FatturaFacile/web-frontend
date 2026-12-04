import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { PoEvaluation, PoStage } from '@domain/procurement/supplier-master.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { catchError, of, switchMap } from 'rxjs';
import { eligibilityAlertType, eligibilityState, issueKey } from './supplier-master.helpers';

/**
 * Purchase order eligibility of a supplier for one stage. Reusable on any purchase order screen with a supplier
 * selector: `<app-supplier-eligibility-banner [supplierId]="id" stage="create" />`. It shows nothing while no supplier
 * is picked, while the supplier is eligible without issues (unless `showOk`) or when the check cannot be loaded.
 */
@Component({
  selector: 'app-supplier-eligibility-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, TranslatePipe],
  template: `
    @if (view(); as v) {
      <nz-alert
        [nzType]="v.type"
        nzShowIcon
        [nzMessage]="'supplier_master.eligibility.state.' + v.state | translate"
        [nzDescription]="description"
        data-testid="eligibility-banner"
      />
      <ng-template #description>
        @if (v.evaluation.issues.length > 0) {
          <ul class="issues">
            @for (issue of v.evaluation.issues; track $index) {
              <li>
                {{ issueKey(issue.code) | translate }}
                @if (issue.document_type) {
                  — {{ 'supplier_master.docType.' + issue.document_type | translate }}
                }
              </li>
            }
          </ul>
        }
        @if (v.evaluation.override; as override) {
          <p class="override">
            {{ 'supplier_master.eligibility.overrideBy' | translate }}: {{ override.reason }}
          </p>
        }
      </ng-template>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:empty {
      display: none;
    }
    .issues {
      margin: 0;
      padding-left: 18px;
    }
    .override {
      margin: 4px 0 0;
    }
  `,
})
export class SupplierEligibilityBannerComponent {
  readonly supplierId = input<string | null | undefined>(null);
  readonly stage = input<PoStage>('create');
  readonly showOk = input(false);

  private readonly api = inject(SupplierMasterApiService);
  protected readonly issueKey = issueKey;

  private readonly evaluation = toSignal(
    toObservable(this.supplierId).pipe(
      switchMap((id) =>
        id
          ? this.api.eligibility(id).pipe(catchError(() => of(null)))
          : of(null),
      ),
    ),
    { initialValue: null },
  );

  protected readonly view = computed(() => {
    const all = this.evaluation();
    if (!all) {
      return null;
    }
    const evaluation: PoEvaluation = all[this.stage()];
    const state = eligibilityState(evaluation);
    if (state === 'ok' && !this.showOk()) {
      return null;
    }
    return { evaluation, state, type: eligibilityAlertType(state) };
  });
}
