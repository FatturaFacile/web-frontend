import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzInputModule } from 'ng-zorro-antd/input';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { apiErrorText } from '../returns.util';
import { RmaApiService } from './rma-api.service';
import { RmaCreateDrawerComponent } from './rma-create-drawer.component';
import { RmaDetailDrawerComponent } from './rma-detail-drawer.component';
import { RMA_CARRIERS, RMA_CHANNELS, RMA_STATUSES, RmaAuthorization, RmaFiscalCountry, RmaQueueFilter, RmaStage, RmaSummary } from './rma.models';
import { ageInDays, channelIcon, countryColor, statusColor } from './rma.util';

interface StageCard {
  stage: RmaStage;
  label: string;
}

/**
 * RMA workbench: KPI strip (pending approvals, in transit, awaiting inspection, ready for settlement), the filterable queue with status badges,
 * channel icons and fiscal country, the create wizard and the detail drawer with approval, inspection and settlement.
 */
@Component({
  selector: 'app-rma-workbench',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    RmaCreateDrawerComponent,
    RmaDetailDrawerComponent,
  ],
  template: `
    <app-page-header [title]="'RMA_ENGINE.TITLE' | translate" [subtitle]="'RMA_ENGINE.SUBTITLE' | translate">
      <button nz-button nzType="primary" (click)="creating.set(true)">{{ 'RMA_ENGINE.NEW_RMA' | translate }}</button>
    </app-page-header>

    <div class="kpi-strip">
      @for (card of stages; track card.stage) {
        <nz-card class="kpi" [class.active]="stage() === card.stage" (click)="toggleStage(card.stage)">
          <nz-statistic [nzValue]="summary()?.[card.stage]?.count ?? 0" [nzTitle]="card.label | translate"></nz-statistic>
          @if ((summary()?.[card.stage]?.overdue ?? 0) > 0) {
            <nz-tag nzColor="red">{{ summary()?.[card.stage]?.overdue }} {{ 'RMA_ENGINE.KPI_OVERDUE' | translate }}</nz-tag>
          }
        </nz-card>
      }
    </div>

    <div class="toolbar">
      <input nz-input style="width: 260px" [ngModel]="search()" (ngModelChange)="search.set($event)" (keyup.enter)="reload()" [placeholder]="'RMA_ENGINE.SEARCH' | translate" />
      <nz-select style="width: 170px" nzAllowClear [ngModel]="status()" (ngModelChange)="status.set($event); reload()" [nzPlaceHolder]="'RMA_ENGINE.FILTER_STATUS' | translate">
        @for (value of statuses; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.STATUS_' + value.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 170px" nzAllowClear [ngModel]="channel()" (ngModelChange)="channel.set($event); reload()" [nzPlaceHolder]="'RMA_ENGINE.FILTER_CHANNEL' | translate">
        @for (value of channels; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.CHANNEL_' + value.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 170px" nzAllowClear [ngModel]="carrier()" (ngModelChange)="carrier.set($event); reload()" [nzPlaceHolder]="'RMA_ENGINE.FILTER_CARRIER' | translate">
        @for (value of carriers; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'RMA_ENGINE.CARRIER_' + value.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select style="width: 130px" nzAllowClear [ngModel]="country()" (ngModelChange)="country.set($event); reload()" [nzPlaceHolder]="'RMA_ENGINE.FILTER_COUNTRY' | translate">
        <nz-option nzValue="IT" nzLabel="IT"></nz-option>
        <nz-option nzValue="CH" nzLabel="CH"></nz-option>
      </nz-select>
    </div>

    <nz-card class="main-card">
      <nz-table
        [nzData]="rows()"
        [nzLoading]="loading()"
        nzSize="small"
        [nzFrontPagination]="false"
        [nzTotal]="total()"
        [nzPageIndex]="page()"
        [nzPageSize]="25"
        (nzPageIndexChange)="goToPage($event)"
      >
        <thead>
          <tr>
            <th>{{ 'RMA_ENGINE.COL_RMA' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_CUSTOMER' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_CHANNEL' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_COUNTRY' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_STATUS' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_CARRIER' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_REQUESTED' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.COL_AGE' | translate }}</th>
            <th class="num">{{ 'RMA_ENGINE.COL_REFUND' | translate }}</th>
            <th>{{ 'RMA_ENGINE.COL_ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr>
              <td><button nz-button nzType="link" nzSize="small" (click)="selected.set(row.id)">{{ row.rma_number }}</button></td>
              <td>{{ row.customer_name }}</td>
              <td><i [class]="icon(row.return_channel)"></i> {{ 'RMA_ENGINE.CHANNEL_' + row.return_channel.toUpperCase() | translate }}</td>
              <td><nz-tag [nzColor]="country2(row.fiscal_country)">{{ row.fiscal_country }}</nz-tag></td>
              <td><nz-tag [nzColor]="color(row.status)">{{ 'RMA_ENGINE.STATUS_' + row.status.toUpperCase() | translate }}</nz-tag></td>
              <td>{{ row.carrier_code ? ('RMA_ENGINE.CARRIER_' + row.carrier_code.toUpperCase() | translate) : '' }}</td>
              <td>{{ row.requested_at?.slice(0, 10) }}</td>
              <td class="num">{{ age(row) }}</td>
              <td class="num">{{ row.total_refund_amount }} {{ row.currency }}</td>
              <td><button nz-button nzSize="small" (click)="selected.set(row.id)">{{ 'RMA_ENGINE.OPEN' | translate }}</button></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <app-rma-create-drawer [visible]="creating()" (closed)="creating.set(false)" (created)="onCreated($event)" />
    <app-rma-detail-drawer [rmaId]="selected()" (closed)="selected.set(null)" (changed)="refreshAfterChange()" />
  `,
  styles: `
    .kpi-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
      margin-bottom: 16px;
    }
    .kpi {
      border-radius: 8px;
      cursor: pointer;
    }
    .kpi.active {
      border-color: var(--primary-color, #1677ff);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .main-card {
      border-radius: 8px;
    }
    .num {
      text-align: right;
    }
    a {
      cursor: pointer;
    }
  `,
})
export class RmaWorkbenchComponent implements OnInit {
  private readonly api = inject(RmaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly stages: StageCard[] = [
    { stage: 'pending_approval', label: 'RMA_ENGINE.KPI_PENDING' },
    { stage: 'in_transit', label: 'RMA_ENGINE.KPI_IN_TRANSIT' },
    { stage: 'awaiting_inspection', label: 'RMA_ENGINE.KPI_AWAITING_INSPECTION' },
    { stage: 'ready_for_settlement', label: 'RMA_ENGINE.KPI_READY_SETTLEMENT' },
  ];
  protected readonly statuses = RMA_STATUSES;
  protected readonly channels = RMA_CHANNELS;
  protected readonly carriers = RMA_CARRIERS;
  protected readonly color = statusColor;
  protected readonly icon = channelIcon;
  protected readonly country2 = countryColor;

  protected readonly summary = signal<RmaSummary | null>(null);
  protected readonly rows = signal<RmaAuthorization[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly creating = signal(false);
  protected readonly selected = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly stage = signal<RmaStage | null>(null);
  protected readonly status = signal<string | null>(null);
  protected readonly channel = signal<RmaQueueFilter['channel'] | null>(null);
  protected readonly carrier = signal<RmaQueueFilter['carrier_code'] | null>(null);
  protected readonly country = signal<RmaFiscalCountry | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  protected age(row: RmaAuthorization): number {
    return ageInDays(row);
  }

  protected toggleStage(stage: RmaStage): void {
    this.stage.set(this.stage() === stage ? null : stage);
    this.reload();
  }

  protected goToPage(page: number): void {
    if (page === this.page()) {
      return;
    }
    this.page.set(page);
    this.load();
  }

  protected reload(): void {
    this.page.set(1);
    this.load();
    this.api.getSummary().subscribe({ next: (response) => this.summary.set(response.data) });
  }

  protected load(): void {
    this.loading.set(true);
    this.api
      .getQueue({
        page: this.page(),
        per_page: 25,
        search: this.search().trim() || undefined,
        stage: this.stage() ?? undefined,
        status: this.status() ?? undefined,
        channel: this.channel() ?? undefined,
        carrier_code: this.carrier() ?? undefined,
        fiscal_country: this.country() ?? undefined,
      })
      .subscribe({
        next: (response) => {
          this.rows.set(response.data);
          this.total.set(response.meta.total);
          this.loading.set(false);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.message.error(apiErrorText(error) ?? this.translate.instant('RMA_ENGINE.LOAD_ERROR'));
        },
      });
  }

  protected onCreated(rma: RmaAuthorization): void {
    this.creating.set(false);
    this.reload();
    this.selected.set(rma.id);
  }

  protected refreshAfterChange(): void {
    this.reload();
  }
}
