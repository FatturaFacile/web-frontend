import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ReturnsLookupsService } from '../returns-lookups.service';
import { apiErrorText, toIso } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RMA_CHANNELS, RmaAnalytics, RmaAnalyticsFilter, RmaChannel } from './rma.models';

/** Return rate analytics: KPIs, reason and disposition split, and the rates by product, category and vendor. */
@Component({
  selector: 'app-rma-analytics',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
  ],
  template: `
    <app-page-header [title]="'RMA_ENGINE.ANALYTICS_TITLE' | translate" [subtitle]="'RMA_ENGINE.ANALYTICS_SUBTITLE' | translate"></app-page-header>

    <div class="toolbar">
      <nz-date-picker [ngModel]="from()" (ngModelChange)="from.set($event)" [nzPlaceHolder]="'RMA_ENGINE.FROM' | translate"></nz-date-picker>
      <nz-date-picker [ngModel]="to()" (ngModelChange)="to.set($event)" [nzPlaceHolder]="'RMA_ENGINE.TO' | translate"></nz-date-picker>
      <nz-select style="width: 180px" nzAllowClear [ngModel]="channel()" (ngModelChange)="channel.set($event)" [nzPlaceHolder]="'RMA_ENGINE.FILTER_CHANNEL' | translate">
        @for (value of channels; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.CHANNEL_' + value.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 220px" nzAllowClear nzShowSearch [ngModel]="supplier()" (ngModelChange)="supplier.set($event)" [nzPlaceHolder]="'RMA_ENGINE.SUPPLIER' | translate">
        @for (option of lookups.suppliers(); track option.id) {
          <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 240px" nzAllowClear nzShowSearch [ngModel]="product()" (ngModelChange)="product.set($event)" [nzPlaceHolder]="'RMA_ENGINE.PRODUCT' | translate">
        @for (option of lookups.products(); track option.id) {
          <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" (click)="load()">{{ 'RMA_ENGINE.APPLY' | translate }}</button>
    </div>

    <nz-spin [nzSpinning]="loading()">
      @if (data(); as d) {
        <div class="kpis">
          <nz-card><nz-statistic [nzValue]="d.totals.returned_units" [nzTitle]="'RMA_ENGINE.TOTAL_RETURNED_UNITS' | translate"></nz-statistic></nz-card>
          <nz-card><nz-statistic [nzValue]="d.totals.return_rate_percent" nzSuffix="%" [nzTitle]="'RMA_ENGINE.TOTAL_RETURN_RATE' | translate"></nz-statistic></nz-card>
          <nz-card><nz-statistic [nzValue]="d.totals.refund_amount" [nzTitle]="'RMA_ENGINE.TOTAL_REFUNDED' | translate"></nz-statistic></nz-card>
          <nz-card><nz-statistic [nzValue]="d.totals.restocking_fee_recovered" [nzTitle]="'RMA_ENGINE.TOTAL_FEE' | translate"></nz-statistic></nz-card>
          <nz-card><nz-statistic [nzValue]="d.totals.write_off_units" [nzTitle]="'RMA_ENGINE.TOTAL_WRITE_OFF' | translate"></nz-statistic></nz-card>
        </div>

        <div class="split">
          <nz-card [nzTitle]="'RMA_ENGINE.BY_REASON' | translate">
            @for (row of d.by_reason; track row.reason) {
              <div class="bar">
                <span>{{ 'RMA_ENGINE.REASON_' + row.reason.toUpperCase() | translate }} ({{ row.units }})</span>
                <nz-progress [nzPercent]="+row.share_percent" nzSize="small"></nz-progress>
              </div>
            } @empty {
              <span class="muted">{{ 'RMA_ENGINE.NO_DATA' | translate }}</span>
            }
          </nz-card>
          <nz-card [nzTitle]="'RMA_ENGINE.BY_DISPOSITION' | translate">
            @for (row of d.by_disposition; track row.disposition) {
              <div class="bar">
                <span>{{ 'RMA_ENGINE.DISPOSITION_' + row.disposition.toUpperCase() | translate }} ({{ row.units }})</span>
                <nz-progress [nzPercent]="+row.share_percent" nzSize="small"></nz-progress>
              </div>
            } @empty {
              <span class="muted">{{ 'RMA_ENGINE.NO_DATA' | translate }}</span>
            }
          </nz-card>
        </div>

        <nz-card class="block" [nzTitle]="'RMA_ENGINE.BY_PRODUCT' | translate">
          <nz-table [nzData]="d.by_product" nzSize="small" [nzPageSize]="10">
            <thead>
              <tr>
                <th>{{ 'RMA_ENGINE.SKU' | translate }}</th>
                <th>{{ 'RMA_ENGINE.PRODUCT' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.UNITS_SOLD' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.RETURNED_UNITS' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.RETURN_RATE' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.DEFECTIVE_RATE' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.TRANSIT_RATE' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.REMORSE_RATE' | translate }}</th>
                <th class="num">{{ 'RMA_ENGINE.TOTAL_REFUNDED' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of d.by_product; track row.product_id) {
                <tr>
                  <td>{{ row.sku }}</td>
                  <td>{{ row.name }}</td>
                  <td class="num">{{ row.units_sold }}</td>
                  <td class="num">{{ row.returned_units }}</td>
                  <td class="num">{{ row.return_rate_percent }}</td>
                  <td class="num">{{ row.defective_rate_percent }}</td>
                  <td class="num">{{ row.transit_damage_rate_percent }}</td>
                  <td class="num">{{ row.remorse_rate_percent }}</td>
                  <td class="num">{{ row.refund_amount }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <div class="split">
          <nz-card [nzTitle]="'RMA_ENGINE.BY_VENDOR' | translate">
            <nz-table [nzData]="d.by_vendor" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'RMA_ENGINE.VENDOR' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.RETURNED_UNITS' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.RETURN_RATE' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.DEFECTIVE_RATE' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of d.by_vendor; track row.supplier_id) {
                  <tr>
                    <td>{{ row.name }}</td>
                    <td class="num">{{ row.returned_units }}</td>
                    <td class="num">{{ row.return_rate_percent }}</td>
                    <td class="num">{{ row.defective_rate_percent }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
          <nz-card [nzTitle]="'RMA_ENGINE.BY_CATEGORY' | translate">
            <nz-table [nzData]="d.by_category" nzSize="small" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'RMA_ENGINE.CATEGORY' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.RETURNED_UNITS' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.RETURN_RATE' | translate }}</th>
                  <th class="num">{{ 'RMA_ENGINE.TOTAL_REFUNDED' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of d.by_category; track row.category_id) {
                  <tr>
                    <td>{{ row.name }}</td>
                    <td class="num">{{ row.returned_units }}</td>
                    <td class="num">{{ row.return_rate_percent }}</td>
                    <td class="num">{{ row.refund_amount }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .split {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(380px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .block {
      margin-bottom: 16px;
    }
    .bar {
      margin-bottom: 8px;
    }
    .num {
      text-align: right;
    }
    .muted {
      color: var(--text-secondary);
    }
  `,
})
export class RmaAnalyticsComponent implements OnInit {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  protected readonly lookups = inject(ReturnsLookupsService);

  protected readonly channels = RMA_CHANNELS;
  protected readonly data = signal<RmaAnalytics | null>(null);
  protected readonly loading = signal(false);
  protected readonly from = signal<Date | null>(null);
  protected readonly to = signal<Date | null>(null);
  protected readonly channel = signal<RmaChannel | null>(null);
  protected readonly supplier = signal<string | null>(null);
  protected readonly product = signal<string | null>(null);

  ngOnInit(): void {
    this.lookups.loadSuppliers();
    this.lookups.searchProducts();
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    const filter: RmaAnalyticsFilter = {
      from: this.from() === null ? undefined : toIso(this.from() as Date),
      to: this.to() === null ? undefined : toIso(this.to() as Date),
      channel: this.channel() ?? undefined,
      supplier_id: this.supplier() ?? undefined,
      product_id: this.product() ?? undefined,
    };
    this.api.getAnalytics(filter).subscribe({
      next: (response) => {
        this.data.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.LOAD_ERROR'));
      },
    });
  }
}
