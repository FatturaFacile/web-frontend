import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { SHELF_LIFE_OVERRIDE_REASONS, SHELF_LIFE_VIOLATION_TYPES, ShelfLifeOverrideLog } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { OverrideLogStore, ShelfLifeLookupStore } from './shelf-life.stores';

/**
 * Immutable audit trail of every pick that departed from the FEFO sequence or the customer's minimum shelf life, with the
 * lot suggested against the lot picked, the reason, the operator and the manager who authorized it.
 */
@Component({
  selector: 'app-fefo-override-logs',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [OverrideLogStore],
  styleUrl: './shelf-life.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SHELF_LIFE_OVERRIDE_LOGS' | translate"
      [subtitle]="'shelfLife.log.immutable' | translate"
    ></app-page-header>

    @if (store.failed()) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="'shelfLife.message.loadFailed' | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="fol-from">
        <span>{{ 'shelfLife.log.dateFrom' | translate }}</span>
        <input
          nz-input
          id="fol-from"
          type="date"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); applyRange()"
        />
      </label>
      <label class="field" for="fol-to">
        <span>{{ 'shelfLife.log.dateTo' | translate }}</span>
        <input
          nz-input
          id="fol-to"
          type="date"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); applyRange()"
        />
      </label>
      <label class="field" for="fol-item">
        <span>{{ 'shelfLife.filter.item' | translate }}</span>
        <nz-select
          nzId="fol-item"
          nzAllowClear
          nzShowSearch
          [ngModel]="store.filters().stock_item_id ?? null"
          (ngModelChange)="store.setFilter('stock_item_id', $event)"
        >
          @for (option of lookups.items(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fol-reason">
        <span>{{ 'shelfLife.log.reason' | translate }}</span>
        <nz-select
          nzId="fol-reason"
          nzAllowClear
          [ngModel]="store.filters().override_reason_code ?? null"
          (ngModelChange)="store.setFilter('override_reason_code', $event)"
        >
          @for (reason of reasons; track reason) {
            <nz-option
              [nzValue]="reason"
              [nzLabel]="'shelfLife.reason.' + reason | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fol-violation">
        <span>{{ 'shelfLife.log.violation' | translate }}</span>
        <nz-select
          nzId="fol-violation"
          nzAllowClear
          [ngModel]="store.filters().violation_type ?? null"
          (ngModelChange)="store.setFilter('violation_type', $event)"
        >
          @for (type of violations; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="'shelfLife.violation.' + type | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="fol-authorizer">
        <span>{{ 'shelfLife.log.authorizer' | translate }}</span>
        <nz-select
          nzId="fol-authorizer"
          nzAllowClear
          [ngModel]="store.filters().authorized_by_user_id ?? null"
          (ngModelChange)="store.setFilter('authorized_by_user_id', $event)"
        >
          @for (authorizer of store.authorizers(); track authorizer.id) {
            <nz-option [nzValue]="authorizer.id" [nzLabel]="authorizer.name"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="clear-filters" (click)="clear()">
        {{ 'shelfLife.filter.clear' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.rows()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 20"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzScroll]="{ x: '1700px' }"
        [nzNoResult]="noLogs"
        (nzPageIndexChange)="store.setPage($event)"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'shelfLife.log.timestamp' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.reference' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.product' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.suggestedLot' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.pickedLot' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.log.percentDelta' | translate }}</th>
            <th scope="col" class="numeric">{{ 'shelfLife.log.residualDays' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.violation' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.reason' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.notes' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.operator' | translate }}</th>
            <th scope="col">{{ 'shelfLife.log.authorizer' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (log of table.data; track log.id) {
            <tr [attr.data-test]="'log-' + log.id">
              <td>{{ log.authorized_at | date: 'yyyy-MM-dd HH:mm' }}</td>
              <td>
                @if (log.pick_list_number) {
                  <div class="mono">{{ log.pick_list_number }}</div>
                }
                @if (log.sales_order_id) {
                  <div class="hint mono">{{ shortId(log.sales_order_id) }}</div>
                }
              </td>
              <td>
                <div>{{ log.sku }}</div>
                <div class="hint">{{ log.item_name }}</div>
              </td>
              <td class="mono">{{ log.recommended_lot_number ?? '-' }}</td>
              <td class="mono">{{ log.selected_lot_number ?? '-' }}</td>
              <td class="numeric" [class.negative]="(log.residual_percent_delta ?? 0) < 0">
                @if (log.residual_percent_delta !== null) {
                  {{ log.residual_percent_delta | number: '1.0-2' }} %
                } @else {
                  -
                }
              </td>
              <td class="numeric">{{ days(log) }}</td>
              <td>
                <nz-tag [nzColor]="log.violation_type === 'shelf_life' ? 'red' : 'orange'">{{
                  'shelfLife.violation.' + log.violation_type | translate
                }}</nz-tag>
              </td>
              <td>{{ 'shelfLife.reason.' + log.override_reason_code | translate }}</td>
              <td>{{ log.justification_notes }}</td>
              <td>{{ log.requested_by_name ?? '-' }}</td>
              <td>{{ log.authorized_by_name ?? '-' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
      <ng-template #noLogs>
        <nz-empty [nzNotFoundContent]="'shelfLife.log.empty' | translate"></nz-empty>
      </ng-template>
    </nz-spin>
  `,
})
export class FefoOverrideLogsComponent implements OnInit {
  protected readonly store = inject(OverrideLogStore);
  protected readonly lookups = inject(ShelfLifeLookupStore);

  protected readonly reasons = SHELF_LIFE_OVERRIDE_REASONS;
  protected readonly violations = SHELF_LIFE_VIOLATION_TYPES;

  protected readonly from = signal('');
  protected readonly to = signal('');

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected applyRange(): void {
    void this.store.setRange(this.from() || null, this.to() || null);
  }

  protected clear(): void {
    this.from.set('');
    this.to.set('');
    void this.store.clearFilters();
  }

  /** Remaining days over the days the customer required (`12 / 30`). */
  protected days(log: ShelfLifeOverrideLog): string {
    const actual = log.calculated_residual_days ?? '-';
    const required = log.required_residual_days ?? '-';
    return `${actual} / ${required}`;
  }

  protected shortId(id: string): string {
    return id.slice(0, 8);
  }
}
