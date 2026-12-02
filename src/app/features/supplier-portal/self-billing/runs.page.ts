import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { RUN_STATUSES, RunStatus } from '@domain/supplier-portal/self-billing.models';
import { DateFormatPipe, MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { RUN_COLORS, runStatusKey, SDI_COLORS, sdiStatusKey } from '../shared/sp-labels';
import { SelfBillingStore } from './self-billing.store';

const PAGE_SIZE = 25;

/** History of the billing runs: period, totals, document number, status and the outcome at SDI. */
@Component({
  selector: 'app-runs-page',
  imports: [
    DateFormatPipe,
    FormsModule,
    MoneyPipe,
    NzButtonModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="'SELF_BILLING.PAGE_TITLE.RUNS' | translate" [subtitle]="'SELF_BILLING.TITLE' | translate">
      <a header-actions nz-button nzType="primary" routerLink="/supplier-portal/self-billing/runs/new" data-testid="new-run">
        {{ 'SELF_BILLING.PAGE_TITLE.NEW_RUN' | translate }}
      </a>
    </app-page-header>

    <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />

    <div class="filters">
      <label for="run-status">{{ 'COMMON.STATUS' | translate }}</label>
      <nz-select nzId="run-status" nzAllowClear [ngModel]="status()" (ngModelChange)="setStatus($event)" [nzPlaceHolder]="'COMMON.ALL_STATUSES' | translate">
        @for (item of statuses; track item) {
          <nz-option [nzValue]="item" [nzLabel]="statusKey(item) | translate" />
        }
      </nz-select>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.runs()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.runsMeta().total"
      [nzPageIndex]="store.runsMeta().currentPage"
      [nzPageSize]="store.runsMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'SELF_BILLING.FIELD.DOCUMENT_NUMBER' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.SUPPLIER' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.PERIOD_FROM' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.PERIOD_TO' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.TOTAL_GROSS' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th>{{ 'SELF_BILLING.FIELD.SDI_STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (run of table.data; track run.id) {
          <tr data-testid="run-row">
            <td>{{ run.documentNumber }}</td>
            <td>{{ run.supplierName }}</td>
            <td>{{ run.agreementNumber }}</td>
            <td>{{ run.periodFrom | appDate: 'shortDate' }}</td>
            <td>{{ run.periodTo | appDate: 'shortDate' }}</td>
            <td>{{ run.totalGross | money: run.currency }}</td>
            <td>
              <nz-tag [nzColor]="colors[run.status]" data-testid="status-tag">{{ statusKey(run.status) | translate }}</nz-tag>
            </td>
            <td>
              @if (run.sdi?.status; as sdi) {
                <nz-tag [nzColor]="sdiColors[sdi]">{{ sdiKey(sdi) | translate }}</nz-tag>
              }
            </td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/supplier-portal/self-billing/runs', run.id]">{{ 'COMMON.VIEW' | translate }}</a>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="9" class="empty">{{ 'SELF_BILLING.MESSAGE.EMPTY_RUNS' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .filters {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filters nz-select {
      min-width: 220px;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class RunsPageComponent implements OnInit {
  protected readonly store = inject(SelfBillingStore);
  protected readonly statuses = RUN_STATUSES;
  protected readonly colors = RUN_COLORS;
  protected readonly sdiColors = SDI_COLORS;
  protected readonly statusKey = runStatusKey;
  protected readonly sdiKey = sdiStatusKey;

  readonly status = signal<RunStatus | null>(null);

  ngOnInit(): void {
    this.load(1);
  }

  setStatus(status: RunStatus | null): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.store.loadRuns({ status: this.status(), page, perPage: PAGE_SIZE });
  }
}
