import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ExpiringSafetyItem } from './hcm-dashboard.models';
import { HcmDashboardStore } from './hcm-dashboard.store';
import {
  closingStatusColor,
  closingStatusKey,
  contractTypeKey,
  employmentTypeKey,
  leaveQueueRoute,
  monthLabel,
  permitStatusKey,
  safetyLabel,
  SECTION_LINKS,
  waitingColor,
  WINDOW_OPTIONS,
} from './hcm-dashboard.utils';
import { HcmDaysTagComponent } from './hcm-days-tag.component';

/**
 * HCM dashboard (`/hr`): headcount, what expires soon (contracts, probations, work permits, safety certificates, PPE,
 * medical visits), the leave requests waiting for a decision and the readiness of the payroll month. Every figure comes
 * from `GET /hr/hcm-dashboard`; every text is a translation key served by the API.
 */
@Component({
  selector: 'app-hcm-dashboard',
  styleUrl: './hcm-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NgTemplateOutlet,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    HcmDaysTagComponent,
  ],
  template: `
    <app-page-header [title]="'HCM_DASH.TITLE' | translate" [subtitle]="'HCM_DASH.NAV' | translate" />

    <div class="toolbar">
      <span id="hcm-window-label" class="muted">{{ 'HCM_DASH.WINDOW_ARIA' | translate }}</span>
      <nz-select
        class="toolbar__select"
        data-testid="window"
        aria-labelledby="hcm-window-label"
        [ngModel]="store.days()"
        (ngModelChange)="changeWindow($event)"
      >
        @for (days of windows; track days) {
          <nz-option [nzValue]="days" [nzLabel]="'HCM_DASH.WINDOW' | translate: { days: days }"></nz-option>
        }
      </nz-select>
      @if (store.data(); as data) {
        <span class="muted" data-testid="as-of">{{ 'HCM_DASH.AS_OF' | translate: { date: data.as_of } }}</span>
      }
    </div>

    @if (store.failed()) {
      <nz-alert nzType="error" nzShowIcon data-testid="error" [nzMessage]="'HCM_DASH.LOAD_ERROR' | translate"></nz-alert>
      <p>
        <button nz-button type="button" data-testid="retry" (click)="reload()">
          {{ 'HCM_DASH.RETRY' | translate }}
        </button>
      </p>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.empty()) {
        <nz-empty data-testid="empty" [nzNotFoundContent]="'HCM_DASH.EMPTY' | translate"></nz-empty>
      } @else if (store.data(); as data) {
        <section aria-labelledby="hcm-headcount-title">
          <h2 id="hcm-headcount-title" class="section-title">{{ 'HCM_DASH.HEADCOUNT' | translate }}</h2>
          <div class="kpi-row" data-testid="headcount">
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-total"
                [nzTitle]="'HCM_DASH.HEADCOUNT_TOTAL' | translate"
                [nzValue]="data.headcount.total"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-active"
                [nzTitle]="'HCM_DASH.HEADCOUNT_ACTIVE' | translate"
                [nzValue]="data.headcount.active"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-probation"
                [nzTitle]="'HCM_DASH.HEADCOUNT_PROBATION' | translate"
                [nzValue]="data.headcount.probation"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-on-leave"
                [nzTitle]="'HCM_DASH.HEADCOUNT_ON_LEAVE' | translate"
                [nzValue]="data.headcount.on_leave"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-suspended"
                [nzTitle]="'HCM_DASH.HEADCOUNT_SUSPENDED' | translate"
                [nzValue]="data.headcount.suspended"
              ></nz-statistic>
            </nz-card>
            <nz-card nzSize="small">
              <nz-statistic
                data-testid="kpi-terminated"
                [nzTitle]="'HCM_DASH.HEADCOUNT_TERMINATED' | translate"
                [nzValue]="data.headcount.terminated_last_12m"
              ></nz-statistic>
            </nz-card>
          </div>

          <div class="grid-2">
            <nz-card nzSize="small" [nzTitle]="'HCM_DASH.BY_EMPLOYMENT_TYPE' | translate">
              <nz-table
                #byType
                nzSize="small"
                data-testid="by-type"
                [nzData]="data.headcount.by_employment_type"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_TYPE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_HEADCOUNT' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of byType.data; track row.employment_type) {
                    <tr>
                      <td>{{ employmentKey(row.employment_type) | translate }}</td>
                      <td>{{ row.headcount }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>
            <nz-card nzSize="small" [nzTitle]="'HCM_DASH.BY_DEPARTMENT' | translate">
              <nz-table
                #byDepartment
                nzSize="small"
                data-testid="by-department"
                [nzData]="data.headcount.by_department"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_DEPARTMENT' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_HEADCOUNT' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of byDepartment.data; track row.department_id ?? row.department_name) {
                    <tr>
                      <td>
                        @if (row.department_id) {
                          {{ row.department_name }}
                        } @else {
                          {{ 'HCM_DASH.NO_DEPARTMENT' | translate }}
                        }
                      </td>
                      <td>{{ row.headcount }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>
          </div>
        </section>

        <section aria-labelledby="hcm-readiness-title">
          <h2 id="hcm-readiness-title" class="section-title">{{ 'HCM_DASH.PAYROLL_READINESS' | translate }}</h2>
          <div class="grid-2">
            <nz-card nzSize="small" data-testid="payroll-card">
              <div class="readiness">
                <strong data-testid="payroll-month">
                  {{ 'HCM_DASH.PAYROLL_MONTH' | translate: { month: month(data.payroll_readiness) } }}
                </strong>
                <nz-tag [nzColor]="statusColor(data.payroll_readiness.closing_status)" data-testid="payroll-status">
                  {{ statusKey(data.payroll_readiness.closing_status) | translate }}
                </nz-tag>
                @if (data.payroll_readiness.ready) {
                  <nz-tag nzColor="success" data-testid="payroll-ready">{{ 'HCM_DASH.PAYROLL_READY' | translate }}</nz-tag>
                } @else {
                  <nz-tag nzColor="error" data-testid="payroll-not-ready">
                    {{ 'HCM_DASH.PAYROLL_NOT_READY' | translate }}
                  </nz-tag>
                }
              </div>
              <div class="readiness__counts">
                <nz-statistic
                  data-testid="payroll-blocking"
                  [nzTitle]="'HCM_RECON.KPI_BLOCKING' | translate"
                  [nzValue]="data.payroll_readiness.blocking_anomalies"
                ></nz-statistic>
                <nz-statistic
                  data-testid="payroll-warning"
                  [nzTitle]="'HCM_RECON.KPI_WARNING' | translate"
                  [nzValue]="data.payroll_readiness.warning_anomalies"
                ></nz-statistic>
              </div>
              <a
                nz-button
                nzType="primary"
                data-testid="open-reconciliation"
                routerLink="/hr/payroll-reconciliation"
                [queryParams]="{ year: data.payroll_readiness.year, month: data.payroll_readiness.month }"
              >
                {{ 'HCM_DASH.OPEN_RECONCILIATION' | translate }}
              </a>
            </nz-card>

            <nz-card nzSize="small" data-testid="leave-card">
              <div class="card-head">
                <h3 class="card-head__title">{{ 'HCM_DASH.PENDING_LEAVE' | translate }}</h3>
                <nz-tag [nzColor]="data.pending_leave_approvals.count > 0 ? 'orange' : 'green'" data-testid="leave-count">
                  {{ data.pending_leave_approvals.count }}
                </nz-tag>
              </div>
              @if (data.pending_leave_approvals.oldest_days !== null) {
                <p class="muted" data-testid="leave-oldest">
                  {{ 'HCM_DASH.PENDING_LEAVE_OLDEST' | translate: { days: data.pending_leave_approvals.oldest_days } }}
                </p>
              }
              <nz-table
                #leave
                nzSize="small"
                data-testid="leave-list"
                [nzData]="data.pending_leave_approvals.items"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_EMPLOYEE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_PERIOD' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_WAITING' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of leave.data; track row.request_id) {
                    <tr>
                      <td>
                        <a [routerLink]="queueRoute(row.source)">
                          {{ row.employee_name ?? ('HCM_DASH.UNKNOWN_EMPLOYEE' | translate) }}
                        </a>
                      </td>
                      <td>{{ row.start_date }} – {{ row.end_date }}</td>
                      <td>
                        <nz-tag [nzColor]="waitingColor(row.days_waiting)" data-testid="waiting-tag">
                          {{ 'HCM_DASH.DAYS_WAITING' | translate: { days: row.days_waiting } }}
                        </nz-tag>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
              <p>
                <a nz-button nzType="link" data-testid="open-leave-queue" routerLink="/leave-management/requests">
                  {{ 'HCM_DASH.OPEN_LEAVE_QUEUE' | translate }}
                </a>
              </p>
            </nz-card>
          </div>
        </section>

        <section aria-labelledby="hcm-expiring-title">
          <h2 id="hcm-expiring-title" class="section-title">{{ 'HCM_DASH.EXPIRING' | translate }}</h2>
          <div class="expiring-grid">
            <nz-card nzSize="small" data-testid="expiring-contracts">
              <ng-container
                [ngTemplateOutlet]="head"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_CONTRACTS', list: data.expiring.contracts, link: links.contracts }"
              />
              <nz-table
                #contracts
                nzSize="small"
                [nzData]="data.expiring.contracts.items"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_EMPLOYEE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_TYPE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_END_DATE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_DAYS' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of contracts.data; track row.contract_id) {
                    <tr>
                      <td><a [routerLink]="['/hr/employees', row.employee_id]">{{ row.full_name }}</a></td>
                      <td>{{ contractKey(row.contract_type) | translate }}</td>
                      <td>{{ row.end_date }}</td>
                      <td><app-hcm-days-tag [days]="row.days_remaining" /></td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>

            <nz-card nzSize="small" data-testid="expiring-probations">
              <ng-container
                [ngTemplateOutlet]="head"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_PROBATIONS', list: data.expiring.probations, link: links.probations }"
              />
              <nz-table
                #probations
                nzSize="small"
                [nzData]="data.expiring.probations.items"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_EMPLOYEE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_END_DATE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_DAYS' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of probations.data; track row.employee_id) {
                    <tr>
                      <td><a [routerLink]="['/hr/employees', row.employee_id]">{{ row.full_name }}</a></td>
                      <td>{{ row.probation_end_date }}</td>
                      <td><app-hcm-days-tag [days]="row.days_remaining" /></td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>

            <nz-card nzSize="small" data-testid="expiring-work-permits">
              <ng-container
                [ngTemplateOutlet]="head"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_WORK_PERMITS', list: data.expiring.work_permits, link: links.work_permits }"
              />
              <nz-table
                #permits
                nzSize="small"
                [nzData]="data.expiring.work_permits.items"
                [nzShowPagination]="false"
                [nzFrontPagination]="false"
                [nzNoResult]="'hrmCommon.empty' | translate"
              >
                <thead>
                  <tr>
                    <th>{{ 'HCM_DASH.COL_EMPLOYEE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_PERMIT_TYPE' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_VALID_UNTIL' | translate }}</th>
                    <th>{{ 'HCM_DASH.COL_STATUS' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of permits.data; track row.employee_id + row.permit_type) {
                    <tr>
                      <td><a [routerLink]="['/hr/employees', row.employee_id]">{{ row.employee_name }}</a></td>
                      <td>{{ row.permit_type }}</td>
                      <td>{{ row.valid_until ?? '–' }}</td>
                      <td>
                        @if (row.days_left !== null) {
                          <app-hcm-days-tag [days]="row.days_left" />
                        } @else {
                          <nz-tag nzColor="red" data-testid="permit-status">{{ permitKey(row.status) | translate }}</nz-tag>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>

            <nz-card nzSize="small" data-testid="expiring-safety-certificates">
              <ng-container
                [ngTemplateOutlet]="safety"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_SAFETY_CERTIFICATES', list: data.expiring.safety_certificates, link: links.safety_certificates }"
              />
            </nz-card>

            <nz-card nzSize="small" data-testid="expiring-ppe">
              <ng-container
                [ngTemplateOutlet]="safety"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_PPE', list: data.expiring.ppe_replacements, link: links.ppe_replacements }"
              />
            </nz-card>

            <nz-card nzSize="small" data-testid="expiring-medical-visits">
              <ng-container
                [ngTemplateOutlet]="safety"
                [ngTemplateOutletContext]="{ title: 'HCM_DASH.EXPIRING_MEDICAL_VISITS', list: data.expiring.medical_visits, link: links.medical_visits }"
              />
            </nz-card>
          </div>
        </section>
      }
    </nz-spin>

    <ng-template #head let-title="title" let-list="list" let-link="link">
      <div class="card-head">
        <h3 class="card-head__title">{{ title | translate }}</h3>
        <span>
          <nz-tag [nzColor]="list.count > 0 ? 'orange' : 'green'" data-testid="section-count">{{ list.count }}</nz-tag>
          <a nz-button nzType="link" nzSize="small" [routerLink]="link">{{ 'HCM_DASH.VIEW_ALL' | translate }}</a>
        </span>
      </div>
      @if (list.count > list.items.length) {
        <p class="muted" data-testid="truncated">
          {{ 'HCM_DASH.TRUNCATED' | translate: { shown: list.items.length, total: list.count } }}
        </p>
      }
    </ng-template>

    <ng-template #safety let-title="title" let-list="list" let-link="link">
      <ng-container [ngTemplateOutlet]="head" [ngTemplateOutletContext]="{ title: title, list: list, link: link }" />
      <nz-table
        #rows
        nzSize="small"
        [nzData]="list.items"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        [nzNoResult]="'hrmCommon.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'HCM_DASH.COL_EMPLOYEE' | translate }}</th>
            <th>{{ 'HCM_DASH.COL_ITEM' | translate }}</th>
            <th>{{ 'HCM_DASH.COL_DUE_DATE' | translate }}</th>
            <th>{{ 'HCM_DASH.COL_DAYS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows.data; track row.subject_id) {
            <tr>
              <td>
                <a [routerLink]="['/hr/employees', row.employee_id]">
                  {{ row.employee_name ?? ('HCM_DASH.UNKNOWN_EMPLOYEE' | translate) }}
                </a>
              </td>
              <td>
                @if (label(row); as item) {
                  @if (item.key) {
                    {{ item.key | translate }}
                  } @else {
                    {{ item.text }}
                  }
                }
              </td>
              <td>{{ row.due_date }}</td>
              <td><app-hcm-days-tag [days]="row.days_left" /></td>
            </tr>
          }
        </tbody>
      </nz-table>
    </ng-template>
  `,
})
export class HcmDashboardComponent implements OnInit {
  protected readonly store = inject(HcmDashboardStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly windows = WINDOW_OPTIONS;
  protected readonly links = SECTION_LINKS;

  protected readonly employmentKey = employmentTypeKey;
  protected readonly contractKey = contractTypeKey;
  protected readonly permitKey = permitStatusKey;
  protected readonly statusKey = closingStatusKey;
  protected readonly statusColor = closingStatusColor;
  protected readonly queueRoute = leaveQueueRoute;
  protected readonly waitingColor = waitingColor;

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.store.load().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ error: () => undefined });
  }

  protected changeWindow(days: number): void {
    this.store.setDays(days);
    this.reload();
  }

  protected month(payroll: { year: number; month: number }): string {
    return monthLabel(payroll.year, payroll.month);
  }

  protected label(item: ExpiringSafetyItem): { key: string | null; text: string } {
    return safetyLabel(item);
  }
}
