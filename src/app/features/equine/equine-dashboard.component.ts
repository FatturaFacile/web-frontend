import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EQ_COMPLIANCE_KEYS,
  EQ_COMPLIANCE_STATUSES,
  EqComplianceKey,
  EqComplianceStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EquineDashboardStore } from './equine.stores';
import { complianceColor } from './equine.util';

/**
 * Control tower of the equine practice: the anti-doping blocks still running, how many deadlines are fine, due soon, overdue
 * or missing, and the compliance table (FEI vaccination, EHV, Coggins, deworming, dentistry, farrier) of every horse.
 */
@Component({
  selector: 'app-equine-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EquineDashboardStore],
  styleUrl: './equine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EQUINE_DASHBOARD' | translate"
      [subtitle]="'EQUINE.UI.dashboard.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('EQUINE.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="eq-horizon">
        <span>{{ 'EQUINE.UI.dashboard.horizon' | translate }}</span>
        <nz-select nzId="eq-horizon" [ngModel]="store.days()" (ngModelChange)="store.load($event)">
          @for (days of horizons; track days) {
            <nz-option
              [nzValue]="days"
              [nzLabel]="'EQUINE.UI.dashboard.horizonDays' | translate: { days }"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="eq-status-filter">
        <span>{{ 'EQUINE.UI.column.status' | translate }}</span>
        <nz-select
          nzId="eq-status-filter"
          nzAllowClear
          [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="statusFilter.set($event ?? null)"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'EQUINE.V.' + status | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="eq-key-filter">
        <span>{{ 'EQUINE.UI.column.deadline' | translate }}</span>
        <nz-select
          nzId="eq-key-filter"
          nzAllowClear
          [nzPlaceHolder]="'EQUINE.UI.filter.all' | translate"
          [ngModel]="keyFilter()"
          (ngModelChange)="keyFilter.set($event ?? null)"
        >
          @for (key of keys; track key) {
            <nz-option [nzValue]="key" [nzLabel]="'EQUINE.V.' + key | translate"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <a nz-button routerLink="/equine/dossiers">{{ 'NAV.EQUINE_DOSSIERS' | translate }}</a>
      <a nz-button routerLink="/equine/clinical">{{ 'NAV.EQUINE_CLINICAL' | translate }}</a>
      <a nz-button routerLink="/equine/stable">{{ 'NAV.EQUINE_STABLE' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.compliance(); as compliance) {
        @if (compliance.antidoping_blocked.length > 0) {
          <nz-alert
            class="feedback"
            data-test="antidoping-banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="
              'EQUINE.UI.dashboard.antidopingBlocked'
                | translate: { count: compliance.antidoping_blocked.length }
            "
            [nzDescription]="blocked"
          ></nz-alert>
          <ng-template #blocked>
            <ul class="plain-list">
              @for (block of compliance.antidoping_blocked; track block.dossier_id) {
                <li data-test="blocked-row">
                  <a [routerLink]="['/equine/dossiers', block.dossier_id]">{{ block.name }}</a>
                  · {{ 'EQUINE.UI.dashboard.clearance' | translate }}
                  {{ block.clearance_at | date: 'short' }}
                </li>
              }
            </ul>
          </ng-template>
        }

        <div class="kpi-grid">
          @for (status of statuses; track status) {
            <nz-card [attr.data-test]="'kpi-' + status">
              <nz-statistic
                [nzTitle]="'EQUINE.V.' + status | translate"
                [nzValue]="compliance.counts[status]"
              ></nz-statistic>
            </nz-card>
          }
          <nz-card data-test="kpi-blocked">
            <nz-statistic
              [nzTitle]="'EQUINE.UI.dashboard.kpiBlocked' | translate"
              [nzValue]="compliance.antidoping_blocked.length"
            ></nz-statistic>
          </nz-card>
        </div>
      }
    </nz-spin>

    <nz-table
      #table
      nzSize="small"
      [nzData]="rows()"
      [nzShowPagination]="rows().length > 20"
      [nzPageSize]="20"
      [nzNoResult]="'EQUINE.UI.empty.compliance' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'EQUINE.UI.column.horse' | translate }}</th>
          <th>{{ 'EQUINE.UI.column.deadline' | translate }}</th>
          <th>{{ 'EQUINE.UI.column.dueDate' | translate }}</th>
          <th>{{ 'EQUINE.UI.column.daysLeft' | translate }}</th>
          <th>{{ 'EQUINE.UI.column.status' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (item of table.data; track item.dossier_id + item.key) {
          <tr data-test="compliance-row">
            <td>
              <a [routerLink]="['/equine/dossiers', item.dossier_id]">{{ item.dossier_name }}</a>
            </td>
            <td>{{ 'EQUINE.V.' + item.key | translate }}</td>
            <td>{{ item.due_date ?? '—' }}</td>
            <td>{{ item.days_left ?? '—' }}</td>
            <td>
              <nz-tag [nzColor]="color(item.status)">{{
                'EQUINE.V.' + item.status | translate
              }}</nz-tag>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class EquineDashboardComponent implements OnInit {
  protected readonly store = inject(EquineDashboardStore);

  protected readonly horizons = [30, 60, 90];
  protected readonly statuses = EQ_COMPLIANCE_STATUSES;
  protected readonly keys = EQ_COMPLIANCE_KEYS;
  protected readonly statusFilter = signal<EqComplianceStatus | null>(null);
  protected readonly keyFilter = signal<EqComplianceKey | null>(null);

  protected readonly rows = computed(() => {
    const status = this.statusFilter();
    const key = this.keyFilter();
    return (this.store.compliance()?.items ?? []).filter(
      (item) => (status === null || item.status === status) && (key === null || item.key === key),
    );
  });

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected color(status: EqComplianceStatus): string {
    return complianceColor(status);
  }
}
