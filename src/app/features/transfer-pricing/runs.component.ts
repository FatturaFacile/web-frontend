import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, TP_RUN_STATUSES, TP_RUN_TYPES } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RunsStore } from './runs.store';
import { runStatusColor, TRANSFER_PRICING_MODULE } from './transfer-pricing.util';

/** Allocation runs (Mod 226): regular cost plus recharges and year-end adjustments with their status, totals and a link to the run and to the wizard. */
@Component({
  selector: 'app-tp-runs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [RunsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_RUNS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.status' | translate"
        [ngModel]="store.filters().status ?? null"
        (ngModelChange)="store.setFilters({ status: $event ?? null })"
      >
        @for (status of statuses; track status) {
          <nz-option
            [nzValue]="status"
            [nzLabel]="'tp.enum.RunStatus.' + status | translate"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'tp.field.runType' | translate"
        [ngModel]="store.filters().run_type ?? null"
        (ngModelChange)="store.setFilters({ run_type: $event ?? null })"
      >
        @for (type of types; track type) {
          <nz-option [nzValue]="type" [nzLabel]="'tp.enum.RunType.' + type | translate"></nz-option>
        }
      </nz-select>
      <input
        nz-input
        type="number"
        [placeholder]="'tp.field.fiscalYear' | translate"
        [ngModel]="store.filters().fiscal_year ?? null"
        (ngModelChange)="store.setFilters({ fiscal_year: $event ? +$event : null })"
      />
      @if (canWrite()) {
        <a nz-button nzType="primary" routerLink="new">{{ 'tp.action.newRun' | translate }}</a>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'tp.runs.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'tp.field.runCode' | translate }}</th>
              <th scope="col">{{ 'tp.field.runType' | translate }}</th>
              <th scope="col">{{ 'tp.field.period' | translate }}</th>
              <th scope="col">{{ 'tp.waterfall.eligible_cost_base' | translate }}</th>
              <th scope="col">{{ 'tp.waterfall.applied_markup_amount' | translate }}</th>
              <th scope="col">{{ 'tp.waterfall.total_recharge_amount' | translate }}</th>
              <th scope="col">{{ 'tp.field.status' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (run of table.data; track run.id) {
              <tr>
                <td>{{ run.run_code }}</td>
                <td>{{ 'tp.enum.RunType.' + run.run_type | translate }}</td>
                <td>{{ run.period_start }} → {{ run.period_end }}</td>
                <td>{{ run.eligible_cost_base }} {{ run.currency }}</td>
                <td>{{ run.applied_markup_amount }} {{ run.currency }}</td>
                <td>{{ run.total_recharge_amount }} {{ run.currency }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(run.status)">{{
                    'tp.enum.RunStatus.' + run.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  <a nz-button nzSize="small" [routerLink]="[run.id]">{{
                    'tp.action.open' | translate
                  }}</a>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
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
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
  `,
})
export class RunsComponent implements OnInit {
  protected readonly store = inject(RunsStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly statuses = TP_RUN_STATUSES;
  protected readonly types = TP_RUN_TYPES;
  protected readonly statusColor = runStatusColor;
  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));

  ngOnInit(): void {
    void this.store.init();
  }
}
