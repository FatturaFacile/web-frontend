import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NsoCycle, NsoMatchStatus, NsoOrder, NsoOrderFilters, NsoOrderStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NsoOrderDetailComponent } from './nso-order-detail.component';
import { NsoOrderImportComponent } from './nso-order-import.component';
import { matchColor, statusColor } from './nso.util';
import { NsoOrdersStore, PaDictionaryStore } from './pa.stores';

/**
 * NSO orders of the healthcare entities of the SSN (issue #285): counters, filterable and paged list, import of a UBL
 * document and the detail drawer with the resolution, the answers and the generation of the PA invoice.
 */
@Component({
  selector: 'app-nso-orders',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NsoOrderDetailComponent,
    NsoOrderImportComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [NsoOrdersStore],
  styles: [
    '.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: var(--space-3, 12px); margin-bottom: var(--space-4, 16px); }',
    '.toolbar { display: flex; gap: var(--space-2, 8px); flex-wrap: wrap; align-items: flex-end; margin-bottom: var(--space-3, 12px); }',
    '.field { display: grid; gap: 4px; min-width: 12rem; }',
    '.grow { flex: 1 1 16rem; }',
    '.num { text-align: right; font-variant-numeric: tabular-nums; }',
    'nz-alert { display: block; margin-bottom: var(--space-3, 12px); }',
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.PA_NSO_ORDERS' | translate">
      <div header-actions>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-testid="nso-import"
          (click)="importOpen.set(true)"
        >
          {{ 'PA.UI.nso.import' | translate }}
        </button>
      </div>
    </app-page-header>

    @if (store.error(); as text) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="text" data-testid="nso-list-error" />
    }

    <div class="kpis" data-testid="nso-kpis">
      <nz-card>
        <nz-statistic
          [nzTitle]="'PA.UI.nso.kpi_total' | translate"
          [nzValue]="store.summary()?.total ?? 0"
        />
      </nz-card>
      <nz-card>
        <nz-statistic
          [nzTitle]="'PA.UI.nso.kpi_unmatched' | translate"
          [nzValue]="store.summary()?.unmatched ?? 0"
        />
      </nz-card>
      <nz-card>
        <nz-statistic
          [nzTitle]="'PA.UI.nso.kpi_to_invoice' | translate"
          [nzValue]="store.summary()?.to_invoice ?? 0"
        />
      </nz-card>
    </div>

    <div class="toolbar">
      <div class="field">
        <label for="nso-filter-status">{{ 'PA.UI.nso.filter_status' | translate }}</label>
        <nz-select
          nzId="nso-filter-status"
          nzAllowClear
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); search()"
        >
          @for (value of statuses(); track value) {
            <nz-option [nzValue]="value" [nzLabel]="'PA.NSO.STATUS.' + value | translate" />
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="nso-filter-match">{{ 'PA.UI.nso.filter_match' | translate }}</label>
        <nz-select
          nzId="nso-filter-match"
          nzAllowClear
          [ngModel]="match()"
          (ngModelChange)="match.set($event ?? null); search()"
        >
          @for (value of matches(); track value) {
            <nz-option [nzValue]="value" [nzLabel]="'PA.NSO.MATCH.' + value | translate" />
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="nso-filter-cycle">{{ 'PA.UI.nso.col_cycle' | translate }}</label>
        <nz-select
          nzId="nso-filter-cycle"
          nzAllowClear
          [ngModel]="cycle()"
          (ngModelChange)="cycle.set($event ?? null); search()"
        >
          @for (value of cycles(); track value) {
            <nz-option [nzValue]="value" [nzLabel]="'PA.NSO.CYCLE.' + value | translate" />
          }
        </nz-select>
      </div>
      <div class="field grow">
        <label for="nso-filter-q">{{ 'COMMON.SEARCH' | translate }}</label>
        <input
          nz-input
          id="nso-filter-q"
          [placeholder]="'PA.UI.nso.search' | translate"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="search()"
        />
      </div>
      <button nz-button type="button" data-testid="nso-search" (click)="search()">
        {{ 'COMMON.SEARCH' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.orders()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 15"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzNoResult]="'PA.UI.nso.empty' | translate"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'PA.UI.nso.col_order' | translate }}</th>
            <th>{{ 'PA.UI.nso.col_date' | translate }}</th>
            <th>{{ 'PA.UI.nso.col_buyer' | translate }}</th>
            <th>{{ 'PA.UI.nso.col_cycle' | translate }}</th>
            <th>{{ 'PA.UI.nso.col_status' | translate }}</th>
            <th>{{ 'PA.UI.nso.col_match' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.col_total' | translate }}</th>
            <th class="num">{{ 'PA.UI.nso.col_lines' | translate }}</th>
            <th>{{ 'COMMON.DETAILS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (order of table.data; track order.id) {
            <tr data-testid="nso-row">
              <td>{{ order.order_id }}</td>
              <td>{{ order.issue_date | date: 'mediumDate' }}</td>
              <td>{{ order.buyer_name }}</td>
              <td>
                @if (order.cycle) {
                  {{ 'PA.NSO.CYCLE.' + order.cycle | translate }}
                }
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(order.status)">{{
                  'PA.NSO.STATUS.' + order.status | translate
                }}</nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="matchColor(order.match_status)">{{
                  'PA.NSO.MATCH.' + order.match_status | translate
                }}</nz-tag>
              </td>
              <td class="num">{{ order.total_gross | number: '1.2-2' }} {{ order.currency }}</td>
              <td class="num">{{ order.lines_count ?? '' }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-testid="nso-open"
                  (click)="open(order)"
                >
                  {{ 'COMMON.DETAILS' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="importOpen()"
      [nzTitle]="'PA.UI.nso.import' | translate"
      [nzFooter]="null"
      [nzWidth]="640"
      (nzOnCancel)="importOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <app-nso-order-import (imported)="onImported()" />
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="store.detail() !== null"
      nzPlacement="right"
      [nzWidth]="860"
      [nzTitle]="'PA.UI.nso.detail' | translate"
      (nzOnClose)="store.closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as order) {
          <app-nso-order-detail [order]="order" (invoiced)="store.closeDetail()" />
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class NsoOrdersComponent implements OnInit {
  protected readonly store = inject(NsoOrdersStore);
  private readonly dictionary = inject(PaDictionaryStore);

  protected readonly importOpen = signal(false);
  protected readonly status = signal<NsoOrderStatus | null>(null);
  protected readonly match = signal<NsoMatchStatus | null>(null);
  protected readonly cycle = signal<NsoCycle | null>(null);
  protected readonly query = signal('');

  protected readonly statuses = computed(() => this.dictionary.catalogs()?.nso_statuses ?? []);
  protected readonly matches = computed(() => this.dictionary.catalogs()?.nso_match_statuses ?? []);
  protected readonly cycles = computed(() => this.dictionary.catalogs()?.nso_cycles ?? []);

  protected readonly statusColor = statusColor;
  protected readonly matchColor = matchColor;

  async ngOnInit(): Promise<void> {
    await Promise.all([this.dictionary.load(), this.store.load({})]);
  }

  protected search(): Promise<void> {
    const q = this.query().trim();
    const filters: NsoOrderFilters = {
      ...(this.status() ? { status: this.status() as NsoOrderStatus } : {}),
      ...(this.match() ? { match_status: this.match() as NsoMatchStatus } : {}),
      ...(this.cycle() ? { cycle: this.cycle() as NsoCycle } : {}),
      ...(q ? { q } : {}),
    };
    return this.store.load(filters);
  }

  protected page(page: number): Promise<void> {
    return this.store.load({ ...this.store.filters(), page });
  }

  protected open(order: NsoOrder): Promise<void> {
    return this.store.open(order.id);
  }

  /** The import already put the new order in the detail; the modal closes. */
  protected onImported(): void {
    this.importOpen.set(false);
  }
}
