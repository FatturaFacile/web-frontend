import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzTableModule } from 'ng-zorro-antd/table';
import { MfcValuationMethod, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  comparePlans,
  MFC_SETTLE_MODULE,
  MFC_VALUATION_METHODS,
  toNumber,
  varianceClass,
} from './manufacturing-costing.util';

/**
 * Settlement of a completed production order: previews the settlement under actual and under standard valuation side by side, then settles the
 * order with the chosen method (confirmation first). Only a user with the settle ability sees the settle button.
 */
@Component({
  selector: 'app-mfc-settlement-drawer',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSegmentedModule,
    NzTableModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="760"
      [nzTitle]="'manufacturing.costing.settlement.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <div class="mfc-row">
          <label>
            <span>{{ 'manufacturing.costing.settlement.posting_date' | translate }}</span>
            <input
              nz-input
              type="date"
              [ngModel]="postingDate()"
              (ngModelChange)="postingDate.set($event)"
              data-testid="mfc-posting-date"
            />
          </label>
          <button
            nz-button
            nzType="primary"
            [nzLoading]="store.loading()"
            (click)="preview()"
            data-testid="mfc-preview"
          >
            {{ 'manufacturing.costing.settlement.preview' | translate }}
          </button>
        </div>

        @if (store.error(); as error) {
          <nz-alert
            nzType="error"
            nzShowIcon
            [nzMessage]="error"
            class="mfc-gap"
            data-testid="mfc-settlement-error"
          />
        }

        @if (comparison(); as rows) {
          <h4>{{ 'manufacturing.costing.settlement.compare' | translate }}</h4>
          <nz-table
            [nzData]="rows"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="mfc-comparison"
          >
            <thead>
              <tr>
                <th>{{ 'manufacturing.costing.settlement.metric_label' | translate }}</th>
                <th class="num">
                  {{ 'manufacturing.costing.enum.valuation_method.actual_cost' | translate }}
                </th>
                <th class="num">
                  {{ 'manufacturing.costing.enum.valuation_method.standard_cost' | translate }}
                </th>
                <th class="num">{{ 'manufacturing.costing.settlement.difference' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows; track row.key) {
                <tr [attr.data-testid]="'mfc-compare-' + row.key">
                  <td>{{ 'manufacturing.costing.settlement.metric.' + row.key | translate }}</td>
                  <td class="num">{{ row.actual | number: '1.2-4' }}</td>
                  <td class="num">{{ row.standard | number: '1.2-4' }}</td>
                  <td class="num" [class]="tone(row.delta)">{{ row.delta | number: '1.2-4' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>

          <div class="mfc-row mfc-gap">
            <span>{{ 'manufacturing.costing.settlement.method' | translate }}</span>
            <nz-segmented
              [nzOptions]="methodOptions()"
              [ngModel]="method()"
              (ngModelChange)="method.set($event)"
              data-testid="mfc-settle-method"
            />
          </div>

          @if (chosen(); as plan) {
            @if (!plan.identity_holds) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'manufacturing.costing.settlement.identity_broken' | translate"
                class="mfc-gap"
                data-testid="mfc-identity-warning"
              />
            }
            @if (plan.co_products.length > 0) {
              <h4>{{ 'manufacturing.costing.settlement.co_products' | translate }}</h4>
              <nz-table [nzData]="plan.co_products" [nzShowPagination]="false" nzSize="small">
                <thead>
                  <tr>
                    <th>{{ 'manufacturing.costing.allocation.col.item' | translate }}</th>
                    <th class="num">
                      {{ 'manufacturing.costing.allocation.col.quantity' | translate }}
                    </th>
                    <th class="num">
                      {{ 'manufacturing.costing.allocation.col.share' | translate }}
                    </th>
                    <th class="num">
                      {{ 'manufacturing.costing.allocation.col.cost' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (co of plan.co_products; track co.item_id) {
                    <tr>
                      <td>{{ itemLabel(co.item_id) }}</td>
                      <td class="num">{{ co.quantity | number: '1.0-4' }}</td>
                      <td class="num">{{ co.share_percentage | number: '1.2-2' }}</td>
                      <td class="num">{{ co.allocated_cost | number: '1.2-4' }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          }

          @if (canSettle) {
            <div class="mfc-actions">
              <button
                nz-button
                nzType="primary"
                nzDanger
                [nzLoading]="store.loading()"
                (click)="confirmSettle()"
                data-testid="mfc-settle"
              >
                {{ 'manufacturing.costing.settlement.settle' | translate }}
              </button>
            </div>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.mfc-row{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:16px}.mfc-row label{display:flex;flex-direction:column;gap:4px;font-size:12px}.mfc-gap{display:block;margin:16px 0}.num{text-align:right;white-space:nowrap}.favorable{color:#389e0d}.unfavorable{color:#cf1322}.mfc-actions{display:flex;justify-content:flex-end;margin-top:24px}',
  ],
})
export class MfcSettlementDrawerComponent {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  readonly orderId = input.required<string>();
  readonly open = input<boolean>(false);
  /** Method the order ledger uses: the settlement starts from it. */
  readonly defaultMethod = input<MfcValuationMethod>('actual_cost');
  readonly closed = output<void>();
  readonly settled = output<void>();

  protected readonly canSettle = inject(PermissionsService).canWrite(MFC_SETTLE_MODULE);
  protected readonly postingDate = signal('');
  protected readonly method = signal<MfcValuationMethod>('actual_cost');

  protected readonly methodOptions = computed(() =>
    MFC_VALUATION_METHODS.map((value) => ({
      value,
      label: this.i18n.translate(`manufacturing.costing.enum.valuation_method.${value}`),
    })),
  );

  protected readonly comparison = computed(() => {
    const actual = this.store.actualPlan();
    const standard = this.store.standardPlan();

    return actual !== null && standard !== null ? comparePlans(actual, standard) : null;
  });

  protected readonly chosen = computed(() =>
    this.method() === 'actual_cost' ? this.store.actualPlan() : this.store.standardPlan(),
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        const method = this.defaultMethod();

        untracked(() => {
          this.store.clearPreview();
          this.method.set(method);
        });
      }
    });
  }

  protected tone(value: number): string {
    return varianceClass(value);
  }

  protected itemLabel(id: string): string {
    return this.store.itemLabels()[id] ?? id;
  }

  protected async preview(): Promise<void> {
    await this.store.previewSettlement(this.orderId(), this.postingDate());
  }

  protected confirmSettle(): void {
    const total = toNumber(this.chosen()?.finished_goods_value);

    this.modal.confirm({
      nzTitle: this.i18n.translate('manufacturing.costing.settlement.confirmTitle'),
      nzContent: this.i18n.translate('manufacturing.costing.settlement.confirmText', {
        value: total.toFixed(2),
      }),
      nzOkText: this.i18n.translate('manufacturing.costing.settlement.settle'),
      nzCancelText: this.i18n.translate('manufacturing.costing.action.cancel'),
      nzOkDanger: true,
      nzOnOk: async () => {
        const result = await this.store.settle(this.orderId(), this.method(), this.postingDate());

        if (result !== null) {
          this.message.success(this.i18n.translate('manufacturing.costing.message.settled'));
          this.settled.emit();
        }
      },
    });
  }
}
