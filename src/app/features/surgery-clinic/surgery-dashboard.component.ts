import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { I18nService, SC_PROCEDURE_STATUSES } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryDashboardStore, SurgeryLookupStore } from './surgery-clinic.stores';
import { errorText } from './surgery-clinic.util';
import { SurgeryStatusTagComponent } from './surgery-shared.components';

/** Clinic dashboard: the figures of the day and the list of the procedures with the entry points of the operating room, billing and fees. */
@Component({
  selector: 'app-surgery-dashboard',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    RouterLink,
    SurgeryStatusTagComponent,
    TranslatePipe,
  ],
  providers: [SurgeryDashboardStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_DASHBOARD' | translate"
      [subtitle]="'SURGERY.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    @if (errorMessage(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <div class="toolbar">
      <a nz-button nzType="primary" data-test="open-board" routerLink="/surgery-clinic/board">{{
        'NAV.SURGERY_BOARD' | translate
      }}</a>
      <a nz-button data-test="open-fees" routerLink="/surgery-clinic/fees">{{
        'NAV.SURGERY_FEES' | translate
      }}</a>
      <a nz-button data-test="open-master" routerLink="/surgery-clinic/master-data">{{
        'NAV.SURGERY_MASTER_DATA' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-today">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.today' | translate"
              [nzValue]="dashboard.today_procedures"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-in-surgery">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.inSurgery' | translate"
              [nzValue]="dashboard.in_surgery"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-kits">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.kitsToSterilize' | translate"
              [nzValue]="dashboard.kits_to_sterilize"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-kits-expiring">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.kitsExpiring' | translate"
              [nzValue]="dashboard.kits_expiring"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-claims">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.draftClaims' | translate"
              [nzValue]="dashboard.draft_claims"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-fees">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.liquidatableFees' | translate"
              [nzValue]="dashboard.liquidatable_fees"
              [nzPrefix]="''"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-narcotics">
            <nz-statistic
              [nzTitle]="'SURGERY.UI.dashboard.narcoticsToday' | translate"
              [nzValue]="dashboard.narcotics_today"
            ></nz-statistic>
          </nz-card>
        </div>
      }
    </nz-spin>

    <h3 class="section-title">{{ 'SURGERY.UI.dashboard.procedures' | translate }}</h3>
    <div class="toolbar">
      <label class="field grow" for="sc-dash-q">
        <span>{{ 'SURGERY.UI.dashboard.search' | translate }}</span>
        <input
          nz-input
          id="sc-dash-q"
          data-test="search"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="reload()"
        />
      </label>
      <label class="field" for="sc-dash-status">
        <span>{{ 'SURGERY.UI.dashboard.status' | translate }}</span>
        <nz-select
          nzId="sc-dash-status"
          nzAllowClear
          style="min-width: 200px"
          [ngModel]="status()"
          (ngModelChange)="status.set($event); reload()"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'SURGERY.V.PROCEDURE_STATUS.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button data-test="refresh" (click)="reload()">
        {{ 'SURGERY.UI.btn.refresh' | translate }}
      </button>
    </div>

    <nz-table
      #table
      [nzData]="store.procedures()"
      [nzShowPagination]="false"
      [nzSize]="'middle'"
      data-test="procedures"
    >
      <thead>
        <tr>
          <th>{{ 'SURGERY.UI.dashboard.code' | translate }}</th>
          <th>{{ 'SURGERY.UI.dashboard.procedure' | translate }}</th>
          <th>{{ 'SURGERY.UI.dashboard.when' | translate }}</th>
          <th>{{ 'SURGERY.UI.dashboard.room' | translate }}</th>
          <th>{{ 'SURGERY.UI.dashboard.surgeon' | translate }}</th>
          <th>{{ 'SURGERY.UI.dashboard.status' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr>
            <td>{{ row.procedure_code }}</td>
            <td>
              {{ row.procedure_name }}<br /><span class="hint">{{ row.patient_reference }}</span>
            </td>
            <td>{{ row.surgery_start_at | date: 'short' }}</td>
            <td>{{ row.operating_room?.code }}</td>
            <td>{{ row.team?.lead_surgeon }}</td>
            <td><app-surgery-status-tag enumName="PROCEDURE_STATUS" [value]="row.status" /></td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/surgery-clinic/procedures', row.id]">{{
                'SURGERY.UI.btn.registry' | translate
              }}</a>
              <a
                nz-button
                nzSize="small"
                [routerLink]="['/surgery-clinic/procedures', row.id, 'billing']"
                >{{ 'SURGERY.UI.btn.billing' | translate }}</a
              >
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="7" class="hint">{{ 'SURGERY.UI.dashboard.empty' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class SurgeryDashboardComponent implements OnInit {
  protected readonly store = inject(SurgeryDashboardStore);
  private readonly lookups = inject(SurgeryLookupStore);
  private readonly i18n = inject(I18nService);

  protected readonly statuses = SC_PROCEDURE_STATUSES;
  protected readonly query = signal('');
  protected readonly status = signal<string | null>(null);

  protected readonly errorMessage = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  ngOnInit(): void {
    void this.lookups.load();
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({ q: this.query().trim(), status: this.status() ?? undefined });
  }
}
