import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  F24_SOURCES,
  F24_STATUSES,
  F24CompileSource,
  TaxF24Delegation,
  TaxF24Status,
  TRANSMISSION_CHANNELS,
  TransmissionChannel,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { F24ListStore } from './tax-payments.stores';
import { activeFilters, defaultDueDate, isoDate } from './tax-payments.util';

interface Feedback {
  type: 'success' | 'error' | 'warning';
  key: string;
  text: string | null;
}

export const STATUS_COLORS: Readonly<Record<TaxF24Status, string>> = {
  draft: 'default',
  validated: 'blue',
  exported: 'gold',
  paid_reconciled: 'green',
};

/** F24 dashboard: the delegations with their status, channel and totals, and the one-click compilation of the periodic F24 from the ERP modules. */
@Component({
  selector: 'app-f24-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [F24ListStore],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAXPAY_F24' | translate"
      [subtitle]="'TAXPAY.UI.list_hint' | translate"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="compile-open"
        (click)="openCompile()"
      >
        {{ 'TAXPAY.UI.compile_from_erp' | translate }}
      </button>
      <a
        nz-button
        nzType="primary"
        header-actions
        data-test="new-f24"
        routerLink="/tax-payments/f24/new"
      >
        {{ 'TAXPAY.UI.new_f24' | translate }}
      </a>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="kpi-grid" data-test="kpis">
      <nz-card nzSize="small">
        <nz-statistic
          [nzTitle]="'TAXPAY.UI.kpi_open_total' | translate"
          [nzValue]="(store.totalDue() | number: '1.2-2') ?? ''"
          nzSuffix="EUR"
        ></nz-statistic>
      </nz-card>
      <nz-card nzSize="small" [class.danger]="store.overdueCount() > 0">
        <nz-statistic
          [nzTitle]="'TAXPAY.UI.kpi_overdue' | translate"
          [nzValue]="store.overdueCount()"
        ></nz-statistic>
      </nz-card>
    </div>

    <div class="toolbar">
      <label class="field">
        <span>{{ 'TAXPAY.UI.f_status' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-status"
          [(ngModel)]="filterStatus"
          (ngModelChange)="reload()"
        >
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'TAXPAY.V.status.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'TAXPAY.UI.f_channel' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-channel"
          [(ngModel)]="filterChannel"
          (ngModelChange)="reload()"
        >
          @for (value of channels; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'TAXPAY.V.channel.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'TAXPAY.UI.f_from' | translate }}</span>
        <input
          nz-input
          type="date"
          data-test="filter-from"
          [(ngModel)]="filterFrom"
          (ngModelChange)="reload()"
        />
      </label>
      <label class="field">
        <span>{{ 'TAXPAY.UI.f_to' | translate }}</span>
        <input
          nz-input
          type="date"
          data-test="filter-to"
          [(ngModel)]="filterTo"
          (ngModelChange)="reload()"
        />
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="f24-table"
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'TAXPAY.UI.col_reference' | translate }}</th>
            <th>{{ 'TAXPAY.UI.col_due_date' | translate }}</th>
            <th>{{ 'TAXPAY.UI.col_model' | translate }}</th>
            <th>{{ 'TAXPAY.UI.col_channel' | translate }}</th>
            <th>{{ 'TAXPAY.UI.col_status' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.col_debit' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.col_credit' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.col_net' | translate }}</th>
            <th>{{ 'TAXPAY.UI.col_actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (item of store.items(); track item.id) {
            <tr [attr.data-test]="'row-' + item.reference">
              <td>
                <a [routerLink]="['/tax-payments/f24', item.id]">{{ item.reference }}</a>
              </td>
              <td>{{ item.payment_due_date }}</td>
              <td>{{ 'TAXPAY.V.model.' + item.model_type | translate }}</td>
              <td>
                <nz-tag
                  [nzColor]="item.transmission_channel === 'ade_f24_entratel' ? 'purple' : 'cyan'"
                >
                  {{ item.transmission_channel === 'ade_f24_entratel' ? 'Entratel' : 'CBI' }}
                </nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="colors[item.status]">{{
                  'TAXPAY.V.status.' + item.status | translate
                }}</nz-tag>
              </td>
              <td class="num">{{ item.total_debit | number: '1.2-2' }}</td>
              <td class="num">{{ item.total_credit_offset | number: '1.2-2' }}</td>
              <td class="num">{{ item.final_net_balance | number: '1.2-2' }}</td>
              <td>
                <a [routerLink]="['/tax-payments/f24', item.id]" data-test="open">{{
                  'TAXPAY.UI.open' | translate
                }}</a>
                @if (item.status === 'draft' || item.status === 'validated') {
                  <a
                    nz-popconfirm
                    data-test="delete"
                    [nzPopconfirmTitle]="'TAXPAY.UI.confirm_delete' | translate"
                    (nzOnConfirm)="remove(item)"
                  >
                    {{ 'TAXPAY.UI.delete' | translate }}
                  </a>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="compileOpen()"
      [nzTitle]="'TAXPAY.UI.compile_title' | translate"
      [nzOkText]="'TAXPAY.UI.compile_submit' | translate"
      [nzCancelText]="'TAXPAY.UI.cancel' | translate"
      [nzOkLoading]="compiling()"
      (nzOnOk)="compile()"
      (nzOnCancel)="compileOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <p class="hint">{{ 'TAXPAY.UI.compile_hint' | translate }}</p>
        <div class="form-grid" data-test="compile-form">
          <label class="field">
            <span>{{ 'TAXPAY.UI.compile_year' | translate }}</span>
            <nz-input-number
              data-test="compile-year"
              [nzMin]="2000"
              [nzMax]="2100"
              [(ngModel)]="year"
            />
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.compile_period_type' | translate }}</span>
            <nz-select
              data-test="compile-period-type"
              [(ngModel)]="periodType"
              (ngModelChange)="period.set(1)"
            >
              <nz-option
                nzValue="month"
                [nzLabel]="'TAXPAY.V.period_type.month' | translate"
              ></nz-option>
              <nz-option
                nzValue="quarter"
                [nzLabel]="'TAXPAY.V.period_type.quarter' | translate"
              ></nz-option>
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.compile_period' | translate }}</span>
            <nz-select
              data-test="compile-period"
              [ngModel]="period()"
              (ngModelChange)="period.set($event)"
            >
              @for (value of periodOptions(); track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="
                    (periodType === 'month' ? 'TAXPAY.V.month.' : 'TAXPAY.V.quarter.') + value
                      | translate
                  "
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'TAXPAY.UI.compile_due_date' | translate }}</span>
            <input nz-input type="date" data-test="compile-due" [(ngModel)]="dueDate" />
          </label>
        </div>
        <p class="hint">{{ 'TAXPAY.UI.compile_sources' | translate }}</p>
        <div data-test="compile-sources">
          @for (source of sources; track source) {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              [ngModel]="selected().includes(source)"
              (ngModelChange)="toggle(source, $event)"
            >
              {{ 'TAXPAY.V.source.' + source | translate }}
            </label>
          }
        </div>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-checkbox data-test="compile-credits" [(ngModel)]="applyCredits">
          {{ 'TAXPAY.UI.compile_apply_credits' | translate }}
        </label>
      </ng-container>
    </nz-modal>
  `,
})
export class F24ListComponent implements OnInit {
  protected readonly store = inject(F24ListStore);
  private readonly router = inject(Router);

  protected readonly statuses = F24_STATUSES;
  protected readonly channels = TRANSMISSION_CHANNELS;
  protected readonly sources = F24_SOURCES;
  protected readonly colors = STATUS_COLORS;
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly compileOpen = signal(false);
  protected readonly compiling = signal(false);
  protected readonly period = signal(new Date().getMonth() || 1);
  protected readonly selected = signal<F24CompileSource[]>([...F24_SOURCES]);

  protected filterStatus: TaxF24Status | null = null;
  protected filterChannel: TransmissionChannel | null = null;
  protected filterFrom: string | null = null;
  protected filterTo: string | null = null;
  protected year = new Date().getFullYear();
  protected periodType: 'month' | 'quarter' = 'month';
  protected dueDate: string | null = null;
  protected applyCredits = true;

  ngOnInit(): void {
    void this.reload();
  }

  protected periodOptions(): number[] {
    return this.periodType === 'quarter' ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  }

  protected async reload(): Promise<void> {
    await this.store.load(
      activeFilters({
        status: this.filterStatus,
        transmission_channel: this.filterChannel,
        from: this.filterFrom,
        to: this.filterTo,
      }),
    );
  }

  protected openCompile(): void {
    this.dueDate = defaultDueDate(this.year, this.periodType, this.period());
    this.compileOpen.set(true);
  }

  protected toggle(source: F24CompileSource, checked: boolean): void {
    this.selected.update((current) =>
      checked ? [...new Set([...current, source])] : current.filter((value) => value !== source),
    );
  }

  protected async compile(): Promise<void> {
    if (this.selected().length === 0) {
      this.feedback.set({ type: 'error', key: 'TAXPAY.UI.compile_no_sources', text: null });
      return;
    }
    this.compiling.set(true);
    const outcome = await this.store.compile({
      year: this.year,
      period_type: this.periodType,
      period: this.period(),
      sources: this.selected(),
      apply_credits: this.applyCredits,
      payment_due_date: this.dueDate ?? isoDate(new Date()),
    });
    this.compiling.set(false);

    if (!outcome.ok || !outcome.value) {
      this.feedback.set({
        type: 'error',
        key: 'TAXPAY.UI.compile_failed',
        text: outcome.problem?.detail ?? null,
      });
      return;
    }
    this.compileOpen.set(false);
    if (outcome.value.warnings.length > 0) {
      this.feedback.set({ type: 'warning', key: 'TAXPAY.UI.compile_offsets_blocked', text: null });
    }
    void this.router.navigate(['/tax-payments/f24', outcome.value.f24.id]);
  }

  protected async remove(item: TaxF24Delegation): Promise<void> {
    const outcome = await this.store.remove(item.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'TAXPAY.UI.deleted', text: null }
        : { type: 'error', key: 'TAXPAY.UI.delete_failed', text: outcome.problem?.detail ?? null },
    );
  }
}
