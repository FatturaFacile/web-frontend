import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { formatQuantity } from '../mrp/mrp.utils';
import { MpsStore } from './mps.store';

const BLOCKING_KEYS: Record<string, string> = {
  plan_not_calculated: 'MPS.R_BLOCK_NOT_CALCULATED',
  nothing_to_release: 'MPS.R_BLOCK_NOTHING',
};

/**
 * The pre-release validation summary before "Freeze and release to MRP": what would be released, the blocking findings, the
 * negative projected balances and the work centres loaded above 100 % in the released buckets (both need an explicit
 * acknowledgement) and the buckets below the safety stock (information only).
 */
@Component({
  selector: 'app-mps-release-modal',
  imports: [
    DatePipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzCheckboxModule,
    NzModalModule,
    NzSpinModule,
    NzTagModule,
  ],
  styles: `
    ul {
      margin: 4px 0 12px;
      padding-left: 20px;
    }
    .muted {
      color: var(--ant-text-color-secondary, rgba(0, 0, 0, 0.45));
    }
    h4 {
      margin: 12px 0 4px;
    }
  `,
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'MPS.R_TITLE' | translate"
      [nzOkText]="'MPS.R_CONFIRM' | translate"
      [nzCancelText]="'MPS.CANCEL' | translate"
      [nzOkLoading]="store.releasing()"
      [nzOkDisabled]="!canConfirm()"
      [nzWidth]="640"
      (nzOnOk)="confirm()"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        <nz-spin [nzSpinning]="store.validating()">
          @if (store.validation(); as validation) {
            <p data-testid="release-summary">
              {{
                'MPS.R_SUMMARY'
                  | translate
                    : {
                        buckets: validation.receipts.buckets,
                        quantity: qty(validation.receipts.quantity),
                        items: validation.receipts.items,
                      }
              }}
            </p>

            @for (code of validation.blocking; track code) {
              <nz-alert
                nzType="error"
                nzShowIcon
                data-testid="release-blocking"
                [nzMessage]="blockingKey(code) | translate"
              ></nz-alert>
            }

            @if (validation.negative_pab.length > 0) {
              <h4 data-testid="release-negative">
                {{ 'MPS.R_NEGATIVE_PAB' | translate: { count: validation.negative_pab.length } }}
              </h4>
              <ul>
                @for (
                  finding of validation.negative_pab;
                  track finding.schedule_id + finding.period_start
                ) {
                  <li>
                    {{ finding.item_code }} · {{ finding.period_start | date: 'dd/MM/yyyy' }}:
                    {{ qty(finding.pab) }}
                  </li>
                }
              </ul>
            }
            @if (validation.rccp_overloads.length > 0) {
              <h4 data-testid="release-overloads">
                {{ 'MPS.R_OVERLOADS' | translate: { count: validation.rccp_overloads.length } }}
              </h4>
              <ul>
                @for (
                  overload of validation.rccp_overloads;
                  track overload.work_center_id + overload.period_start
                ) {
                  <li>
                    {{ overload.work_center_name }} ·
                    {{ overload.period_start | date: 'dd/MM/yyyy' }}: {{ overload.load_pct }}%
                  </li>
                }
              </ul>
            }
            @if (validation.below_safety_stock.length > 0) {
              <h4 class="muted" data-testid="release-safety">
                {{
                  'MPS.R_BELOW_SAFETY' | translate: { count: validation.below_safety_stock.length }
                }}
              </h4>
            }
            @if (
              validation.negative_pab.length === 0 &&
              validation.rccp_overloads.length === 0 &&
              validation.blocking.length === 0
            ) {
              <nz-alert
                nzType="success"
                nzShowIcon
                data-testid="release-clean"
                [nzMessage]="'MPS.R_NO_FINDINGS' | translate"
              ></nz-alert>
            }
            @if (validation.requires_acknowledgement) {
              <label
                for="mps-release-ack"
                nzId="mps-release-ack"
                nz-checkbox
                data-testid="release-ack"
                [ngModel]="acknowledged()"
                (ngModelChange)="acknowledged.set($event)"
              >
                {{ 'MPS.R_ACK' | translate }}
              </label>
            }
          }
        </nz-spin>
      </ng-container>
    </nz-modal>
  `,
})
export class MpsReleaseModalComponent {
  protected readonly store = inject(MpsStore);

  readonly open = model(false);
  protected readonly acknowledged = signal(false);

  protected readonly canConfirm = computed(() => {
    const validation = this.store.validation();

    return (
      validation !== null &&
      validation.can_release &&
      (!validation.requires_acknowledgement || this.acknowledged())
    );
  });

  constructor() {
    effect(() => {
      if (this.open()) {
        untracked(() => {
          this.acknowledged.set(false);
          this.store.loadValidation().subscribe();
        });
      }
    });
  }

  protected qty(value: number): string {
    return formatQuantity(value);
  }

  protected blockingKey(code: string): string {
    return BLOCKING_KEYS[code] ?? 'MPS.R_BLOCK_NOTHING';
  }

  protected confirm(): void {
    this.store.release(this.acknowledged()).subscribe((result) => {
      if (result !== null) {
        this.open.set(false);
      }
    });
  }
}
