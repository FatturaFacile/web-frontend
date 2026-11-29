import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NutritionDashboardStore } from './nutrition.stores';
import { daysUntil, errorText } from './nutrition.util';

/**
 * Practice dashboard: active patients, follow-ups due (overdue ones highlighted), diary entries waiting for a review, packages about to expire,
 * published plans and Sistema TS transmissions still pending, with the quick actions of the day.
 */
@Component({
  selector: 'app-nutrition-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NutritionDashboardStore],
  styleUrl: './nutrition.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NUTRITION_DASHBOARD' | translate"
      [subtitle]="'NUTRITION.DASH.subtitle' | translate"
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
      <a
        nz-button
        nzType="primary"
        data-test="new-patient"
        routerLink="/nutrition/patients"
        [queryParams]="{ new: 1 }"
        >{{ 'NUTRITION.DASH.newPatient' | translate }}</a
      >
      <a nz-button data-test="patients" routerLink="/nutrition/patients">{{
        'NAV.NUTRITION_PATIENTS' | translate
      }}</a>
      <a nz-button data-test="billing-profile" routerLink="/nutrition/billing-profile">{{
        'NAV.NUTRITION_BILLING_PROFILE' | translate
      }}</a>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="kpi-grid">
          <nz-card data-test="kpi-patients">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.activePatients' | translate"
              [nzValue]="dashboard.active_patients"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-follow-ups">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.followUpsDue' | translate"
              [nzValue]="dashboard.follow_ups_due.length"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-diary">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.unreviewedDiary' | translate"
              [nzValue]="dashboard.unreviewed_diary_entries"
            ></nz-statistic>
            @if (dashboard.unreviewed_diary_entries > 0) {
              <nz-badge
                nzStatus="processing"
                [nzText]="'NUTRITION.DASH.toReview' | translate"
                data-test="diary-badge"
              ></nz-badge>
            }
          </nz-card>
          <nz-card data-test="kpi-expiring">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.expiringPackages' | translate"
              [nzValue]="dashboard.expiring_packages.length"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-plans">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.publishedPlans' | translate"
              [nzValue]="dashboard.published_plans"
            ></nz-statistic>
          </nz-card>
          <nz-card data-test="kpi-transmissions">
            <nz-statistic
              [nzTitle]="'NUTRITION.KPI.pendingTransmissions' | translate"
              [nzValue]="dashboard.pending_transmissions"
            ></nz-statistic>
          </nz-card>
        </div>

        <div class="two-columns">
          <nz-card [nzTitle]="'NUTRITION.DASH.followUps' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dashboard.follow_ups_due"
              [nzShowPagination]="false"
              [nzNoResult]="'NUTRITION.EMPTY.followUps' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'NUTRITION.COL.patient' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.nextVisit' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.remainingVisits' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.state' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of dashboard.follow_ups_due; track item.package_id) {
                  <tr data-test="follow-up-row" [attr.data-overdue]="item.overdue">
                    <td>
                      <a [routerLink]="['/nutrition/patients', item.record_id]">{{
                        item.patient_name
                      }}</a>
                    </td>
                    <td>{{ item.next_recommended_visit_date | date: 'mediumDate' }}</td>
                    <td class="amount">{{ item.remaining_visits }}</td>
                    <td>
                      @if (item.overdue) {
                        <nz-tag nzColor="red" data-test="overdue-tag">{{
                          'NUTRITION.DASH.overdue'
                            | translate: { days: overdueDays(item.next_recommended_visit_date) }
                        }}</nz-tag>
                      } @else {
                        <nz-tag nzColor="gold">{{
                          'NUTRITION.DASH.dueIn'
                            | translate: { days: dueInDays(item.next_recommended_visit_date) }
                        }}</nz-tag>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>

          <nz-card [nzTitle]="'NUTRITION.DASH.expiring' | translate">
            <nz-table
              nzSize="small"
              [nzData]="dashboard.expiring_packages"
              [nzShowPagination]="false"
              [nzNoResult]="'NUTRITION.EMPTY.expiring' | translate"
            >
              <thead>
                <tr>
                  <th>{{ 'NUTRITION.COL.patient' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.package' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.validUntil' | translate }}</th>
                  <th>{{ 'NUTRITION.COL.visits' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of dashboard.expiring_packages; track item.package_id) {
                  <tr data-test="expiring-row">
                    <td>
                      <a [routerLink]="['/nutrition/patients', item.record_id]">{{
                        item.patient_name
                      }}</a>
                    </td>
                    <td>{{ item.name }}</td>
                    <td>{{ item.validity_expires_at | date: 'mediumDate' }}</td>
                    <td class="amount">
                      {{ item.total_visits - item.remaining_visits }} / {{ item.total_visits }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>
        </div>
      }
    </nz-spin>
  `,
})
export class NutritionDashboardComponent implements OnInit {
  protected readonly store = inject(NutritionDashboardStore);
  private readonly i18n = inject(I18nService);

  protected readonly errorMessage = computed(() => {
    const error = this.store.error();
    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected overdueDays(date: string | null): number {
    return Math.abs(Math.min(0, daysUntil(date) ?? 0));
  }

  protected dueInDays(date: string | null): number {
    return Math.max(0, daysUntil(date) ?? 0);
  }
}
