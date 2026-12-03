import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { map } from 'rxjs';
import { MfcBucket, MfcLedgerStatus, MfcValuationMethod, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfcEntryFormComponent } from './mfc-entry-form.component';
import { MfcErrorComponent } from './mfc-error.component';
import { MfcRulesComponent } from './mfc-rules.component';
import { MfcSettlementDrawerComponent } from './mfc-settlement-drawer.component';
import { MfcWaterfallChartComponent } from './mfc-waterfall-chart.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  canSettleOrder,
  ledgerStatusColor,
  MFC_MODULE,
  MFC_VALUATION_METHODS,
  MFC_VARIANCE_COLUMNS,
  round,
  varianceClass,
} from './manufacturing-costing.util';

/**
 * Cost sheet of a production order: planned versus actual cost per bucket with the variance, the real-time WIP balance, the planned and actual unit
 * cost, the cost bridge (waterfall), the WIP ledger entries, the variance decomposition, the co / by-product allocation and the order settlement.
 */
@Component({
  selector: 'app-mfc-order-sheet',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    MfcEntryFormComponent,
    MfcErrorComponent,
    MfcRulesComponent,
    MfcSettlementDrawerComponent,
    MfcWaterfallChartComponent,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.sheet(); as sheet) {
      <app-page-header
        [title]="
          'manufacturing.costing.sheet.title' | translate: { order: sheet.order.order_number }
        "
        [subtitle]="'manufacturing.costing.sheet.subtitle' | translate"
      />
    } @else {
      <app-page-header [title]="'manufacturing.costing.sheet.heading' | translate" />
    }
    <app-mfc-error />

    <div class="mfc-toolbar">
      <a nz-button [routerLink]="['/manufacturing-costing/orders']" data-testid="mfc-back">{{
        'manufacturing.costing.sheet.back' | translate
      }}</a>
    </div>

    @if (store.sheet(); as sheet) {
      <div class="mfc-summary" data-testid="mfc-sheet-summary">
        <span
          >{{ 'manufacturing.costing.sheet.item' | translate }}:
          <strong>{{ sheet.order.item_code }} {{ sheet.order.item_name }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.sheet.order_status' | translate }}:
          <nz-tag>{{
            'manufacturing.costing.enum.order_status.' + sheet.order.status | translate
          }}</nz-tag></span
        >
        @if (sheet.ledger; as ledger) {
          <span
            >{{ 'manufacturing.costing.sheet.ledger_status' | translate }}:
            <nz-tag [nzColor]="statusColor(ledger.status)" data-testid="mfc-ledger-status">
              {{ 'manufacturing.costing.enum.ledger_status.' + ledger.status | translate }}
            </nz-tag></span
          >
        }
        <span
          >{{ 'manufacturing.costing.sheet.quantity' | translate }}:
          <strong
            >{{ sheet.order.completed_quantity | number: '1.0-4' }} /
            {{ sheet.order.target_quantity | number: '1.0-4' }} {{ sheet.order.uom }}</strong
          ></span
        >
        <span class="valuation"
          >{{ 'manufacturing.costing.sheet.valuation' | translate }}:
          <nz-select
            class="mfc-valuation"
            [ngModel]="valuationOf(sheet.ledger?.valuation_method)"
            (ngModelChange)="onValuation($event)"
            [disabled]="!canWrite || sheet.is_settled"
            [attr.aria-label]="'manufacturing.costing.sheet.valuation' | translate"
            data-testid="mfc-valuation-select"
          >
            @for (method of methods; track method) {
              <nz-option
                [nzValue]="method"
                [nzLabel]="'manufacturing.costing.enum.valuation_method.' + method | translate"
              />
            }
          </nz-select>
        </span>
        @if (settlable()) {
          <button
            nz-button
            nzType="primary"
            (click)="settleOpen.set(true)"
            data-testid="mfc-open-settlement"
          >
            {{ 'manufacturing.costing.sheet.settlement' | translate }}
          </button>
        }
        @if (sheet.is_settled && sheet.ledger?.settled_at) {
          <nz-tag nzColor="green" data-testid="mfc-settled">
            {{ 'manufacturing.costing.sheet.settled_at' | translate }}:
            {{ sheet.ledger?.settled_at | date: 'short' }}
          </nz-tag>
        }
      </div>

      <div nz-row [nzGutter]="16" class="mfc-stats" data-testid="mfc-stats">
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'manufacturing.costing.sheet.stat.planned_unit' | translate"
              [nzValue]="(sheet.planned_unit_cost | number: '1.2-4') ?? ''"
            />
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'manufacturing.costing.sheet.stat.actual_unit' | translate"
              [nzValue]="(sheet.actual_unit_cost | number: '1.2-4') ?? ''"
              [nzValueStyle]="{
                color: unitColor(sheet.actual_unit_cost - sheet.planned_unit_cost),
              }"
            />
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'manufacturing.costing.sheet.stat.wip' | translate"
              [nzValue]="(sheet.wip_balance | number: '1.2-2') ?? ''"
              data-testid="mfc-wip"
            />
          </nz-card>
        </div>
        <div nz-col [nzSpan]="6">
          <nz-card>
            <nz-statistic
              [nzTitle]="'manufacturing.costing.sheet.stat.variance' | translate"
              [nzValue]="(totalVariance() | number: '1.2-2') ?? ''"
              [nzValueStyle]="{ color: unitColor(totalVariance()) }"
            />
          </nz-card>
        </div>
      </div>

      <nz-card class="mfc-card" [nzTitle]="'manufacturing.costing.sheet.bucket.title' | translate">
        <nz-table
          [nzData]="sheet.buckets"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="mfc-buckets"
        >
          <thead>
            <tr>
              <th>{{ 'manufacturing.costing.sheet.col.bucket' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.sheet.col.planned' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.sheet.col.actual' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.sheet.col.variance' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.sheet.col.variance_pct' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (bucket of sheet.buckets; track bucket.key) {
              <tr [attr.data-testid]="'mfc-bucket-' + bucket.key">
                <td>{{ 'manufacturing.costing.bucket.' + bucket.key | translate }}</td>
                <td class="num">{{ bucket.planned | number: '1.2-2' }}</td>
                <td class="num">{{ bucket.actual | number: '1.2-2' }}</td>
                <td class="num" [class]="tone(bucket.variance)">
                  {{ bucket.variance | number: '1.2-2' }}
                </td>
                <td class="num" [class]="tone(bucket.variance)">
                  {{ percent(bucket) | number: '1.1-1' }}%
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>

      @if (sheet.waterfall.length > 0) {
        <nz-card
          class="mfc-card"
          [nzTitle]="'manufacturing.costing.sheet.waterfall.title' | translate"
        >
          <app-mfc-waterfall-chart
            [steps]="sheet.waterfall"
            [label]="'manufacturing.costing.sheet.waterfall.title' | translate"
          />
        </nz-card>
      }

      <nz-card class="mfc-card">
        <nz-tabs>
          <nz-tab [nzTitle]="'manufacturing.costing.sheet.tab.entries' | translate">
            @if (canWrite && !sheet.is_settled) {
              <app-mfc-entry-form [orderId]="orderId()" />
            }
            <nz-table
              [nzData]="store.entries()"
              [nzShowPagination]="false"
              nzSize="small"
              [nzScroll]="{ x: '900px' }"
              data-testid="mfc-entries"
            >
              <thead>
                <tr>
                  <th>{{ 'manufacturing.costing.entries.col.date' | translate }}</th>
                  <th>{{ 'manufacturing.costing.entries.col.type' | translate }}</th>
                  <th>{{ 'manufacturing.costing.entries.col.description' | translate }}</th>
                  <th class="num">
                    {{ 'manufacturing.costing.entries.col.standard' | translate }}
                  </th>
                  <th class="num">{{ 'manufacturing.costing.entries.col.actual' | translate }}</th>
                  <th class="num">
                    {{ 'manufacturing.costing.entries.col.wip_delta' | translate }}
                  </th>
                  <th class="num">
                    {{ 'manufacturing.costing.entries.col.wip_balance' | translate }}
                  </th>
                </tr>
              </thead>
              <tbody>
                @for (entry of store.entries(); track entry.id) {
                  <tr data-testid="mfc-entry-row">
                    <td>{{ entry.posting_date }}</td>
                    <td>
                      {{ 'manufacturing.costing.enum.entry_type.' + entry.entry_type | translate }}
                    </td>
                    <td>{{ entry.description }}</td>
                    <td class="num">{{ entry.standard_amount | number: '1.2-2' }}</td>
                    <td class="num">{{ entry.actual_amount | number: '1.2-2' }}</td>
                    <td class="num" [class]="entry.wip_delta < 0 ? 'favorable' : ''">
                      {{ entry.wip_delta | number: '1.2-2' }}
                    </td>
                    <td class="num strong">{{ entry.wip_balance_after | number: '1.2-2' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'manufacturing.costing.sheet.tab.variances' | translate">
            @if (store.variances().length === 0) {
              <nz-alert
                nzType="info"
                nzShowIcon
                [nzMessage]="'manufacturing.costing.variances.empty' | translate"
                data-testid="mfc-variances-empty"
              />
            } @else {
              <nz-table
                [nzData]="store.variances()"
                [nzShowPagination]="false"
                nzSize="small"
                [nzScroll]="{ x: '1500px' }"
                data-testid="mfc-variances"
              >
                <thead>
                  <tr>
                    <th>{{ 'manufacturing.costing.variances.col.line' | translate }}</th>
                    <th class="num">{{ 'manufacturing.costing.variance.standard' | translate }}</th>
                    <th class="num">{{ 'manufacturing.costing.variance.actual' | translate }}</th>
                    @for (column of columns; track column) {
                      <th class="num">
                        {{ 'manufacturing.costing.variance.' + column | translate }}
                      </th>
                    }
                    <th class="num">
                      {{ 'manufacturing.costing.variance.total_variance' | translate }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of store.variances(); track row.id) {
                    <tr
                      [attr.data-testid]="'mfc-variance-' + row.scope"
                      [class.order-row]="row.scope === 'order'"
                    >
                      <td>
                        @if (row.scope === 'order') {
                          {{ 'manufacturing.costing.variance.order_row' | translate }}
                        } @else {
                          {{ row.label ?? row.line_reference }}
                        }
                      </td>
                      <td class="num">{{ row.standard_cost_for_output | number: '1.2-2' }}</td>
                      <td class="num">{{ row.actual_cost | number: '1.2-2' }}</td>
                      @for (column of columns; track column) {
                        <td class="num" [class]="tone(row[column])">
                          {{ row[column] | number: '1.2-2' }}
                        </td>
                      }
                      <td class="num strong" [class]="tone(row.total_variance)">
                        {{ row.total_variance | number: '1.2-2' }}
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>

          <nz-tab [nzTitle]="'manufacturing.costing.sheet.tab.allocation' | translate">
            @if (sheet.settlement; as settlement) {
              @if (settlement.co_products.length > 0) {
                <nz-table
                  [nzData]="settlement.co_products"
                  [nzShowPagination]="false"
                  nzSize="small"
                  data-testid="mfc-co-products"
                >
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
                      <th class="num">
                        {{ 'manufacturing.costing.allocation.col.unit_cost' | translate }}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (co of settlement.co_products; track co.item_id) {
                      <tr data-testid="mfc-co-row">
                        <td>{{ itemLabel(co.item_id) }}</td>
                        <td class="num">{{ co.quantity | number: '1.0-4' }}</td>
                        <td class="num">{{ co.share_percentage | number: '1.2-2' }}</td>
                        <td class="num">{{ co.allocated_cost | number: '1.2-4' }}</td>
                        <td class="num">{{ co.unit_cost | number: '1.2-6' }}</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              } @else {
                <nz-alert
                  nzType="info"
                  nzShowIcon
                  [nzMessage]="'manufacturing.costing.allocation.empty' | translate"
                />
              }
            }
            @if (sheet.ledger; as ledger) {
              <p class="mfc-summary" data-testid="mfc-credits">
                <span
                  >{{ 'manufacturing.costing.allocation.co_allocated' | translate }}:
                  <strong>{{ ledger.co_product_allocated_cost | number: '1.2-2' }}</strong></span
                >
                <span
                  >{{ 'manufacturing.costing.allocation.by_product_credit' | translate }}:
                  <strong>{{ ledger.by_product_scrap_credit | number: '1.2-2' }}</strong></span
                >
              </p>
            }
            <h4>{{ 'manufacturing.costing.rules.title' | translate }}</h4>
            <app-mfc-rules />
          </nz-tab>
        </nz-tabs>
      </nz-card>

      <app-mfc-settlement-drawer
        [orderId]="orderId()"
        [open]="settleOpen()"
        [defaultMethod]="valuationOf(sheet.ledger?.valuation_method)"
        (closed)="settleOpen.set(false)"
        (settled)="onSettled()"
      />
    }
  `,
  styles: [
    `
      .mfc-toolbar {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
      }
      .mfc-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 24px;
        align-items: center;
        margin-bottom: 16px;
        font-size: 13px;
      }
      .mfc-stats {
        margin-bottom: 16px;
      }
      .mfc-card {
        margin-bottom: 16px;
        display: block;
      }
      .mfc-valuation {
        min-width: 200px;
      }
      .num {
        text-align: right;
        white-space: nowrap;
      }
      .strong {
        font-weight: 600;
      }
      .favorable {
        color: #389e0d;
      }
      .unfavorable {
        color: #cf1322;
      }
      .order-row td {
        font-weight: 600;
        background: rgba(22, 119, 255, 0.06);
      }
    `,
  ],
})
export class MfcOrderSheetComponent {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly route = inject(ActivatedRoute);
  private readonly permissions = inject(PermissionsService);

  protected readonly canWrite = this.permissions.canWrite(MFC_MODULE);
  protected readonly methods = MFC_VALUATION_METHODS;
  protected readonly columns = MFC_VARIANCE_COLUMNS;
  protected readonly settleOpen = signal(false);
  protected readonly orderId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('orderId') ?? '')),
    { initialValue: this.route.snapshot.paramMap.get('orderId') ?? '' },
  );

  protected readonly settlable = computed(() => {
    const sheet = this.store.sheet();

    return sheet !== null && canSettleOrder(sheet.order.status, sheet.is_settled);
  });

  protected readonly totalVariance = computed(() =>
    round(
      (this.store.sheet()?.buckets ?? []).reduce((sum, bucket) => sum + bucket.variance, 0),
      4,
    ),
  );

  constructor() {
    effect(() => {
      const id = this.orderId();

      if (id !== '') {
        untracked(() => {
          void this.store.loadLookups();
          void this.store.loadOrderDetail(id);
        });
      }
    });
  }

  protected statusColor(status: MfcLedgerStatus): string {
    return ledgerStatusColor(status);
  }

  protected valuationOf(method: MfcValuationMethod | undefined): MfcValuationMethod {
    return method ?? 'standard_cost';
  }

  protected tone(value: number): string {
    return varianceClass(value);
  }

  protected unitColor(value: number): string {
    const tone = varianceClass(value);

    return tone === 'favorable' ? '#389e0d' : tone === 'unfavorable' ? '#cf1322' : 'inherit';
  }

  protected percent(bucket: MfcBucket): number {
    return bucket.planned === 0 ? 0 : round((bucket.variance / bucket.planned) * 100, 1);
  }

  protected itemLabel(id: string): string {
    return this.store.itemLabels()[id] ?? id;
  }

  protected async onValuation(method: MfcValuationMethod): Promise<void> {
    await this.store.updateValuation(this.orderId(), method);
  }

  protected onSettled(): void {
    this.settleOpen.set(false);
  }
}
