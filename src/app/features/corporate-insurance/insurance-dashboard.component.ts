import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { alertColor, amountOf, enumKey } from './corporate-insurance.util';
import { DashboardStore } from './dashboard.store';
import { UncoveredAssetsDrawerComponent } from './uncovered-assets-drawer.component';

/**
 * The insurance dashboard (Mod 225): annual premiums per currency, active policies, the cancellation deadlines at 90 / 60 / 30 days, the uninsured
 * assets (with the banner that opens the detect-and-assign drawer), the open claims with their reserve and expected indemnities.
 */
@Component({
  selector: 'app-ci-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    UncoveredAssetsDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzGridModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [DashboardStore],
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CORPORATE_INSURANCE_DASHBOARD' | translate"
    ></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.data(); as data) {
        @if (data.uninsured_assets > 0) {
          <nz-alert
            class="banner"
            nzType="warning"
            nzShowIcon
            [nzMessage]="
              'corporate_insurance.label.uninsured_banner'
                | translate: { count: data.uninsured_assets }
            "
            [nzAction]="detect"
          ></nz-alert>
          <ng-template #detect>
            <button nz-button nzSize="small" nzType="primary" (click)="gapOpen.set(true)">
              {{ 'corporate_insurance.action.detect_gaps' | translate }}
            </button>
          </ng-template>
        }

        <div nz-row [nzGutter]="[16, 16]">
          <div nz-col nzXs="24" nzMd="12" nzXl="8">
            <nz-card [nzTitle]="'corporate_insurance.kpi.annual_premiums' | translate">
              @for (premium of data.annual_premiums; track premium.currency) {
                <nz-statistic
                  [nzValue]="premium.net | money: premium.currency"
                  [nzTitle]="premium.currency"
                ></nz-statistic>
              } @empty {
                <nz-statistic nzValue="—"></nz-statistic>
              }
            </nz-card>
          </div>
          <div nz-col nzXs="12" nzMd="6" nzXl="4">
            <nz-card>
              <nz-statistic
                [nzValue]="data.active_policies"
                [nzTitle]="'corporate_insurance.kpi.active_policies' | translate"
              ></nz-statistic>
            </nz-card>
          </div>
          <div nz-col nzXs="12" nzMd="6" nzXl="4">
            <nz-card>
              <nz-statistic
                [nzValue]="data.uninsured_assets"
                [nzTitle]="'corporate_insurance.kpi.uninsured_assets' | translate"
                [nzValueStyle]="data.uninsured_assets > 0 ? { color: '#cf1322' } : {}"
              ></nz-statistic>
            </nz-card>
          </div>
          <div nz-col nzXs="12" nzMd="6" nzXl="4">
            <nz-card>
              <nz-statistic
                [nzValue]="data.open_claims"
                [nzTitle]="'corporate_insurance.kpi.open_claims' | translate"
              ></nz-statistic>
            </nz-card>
          </div>
          <div nz-col nzXs="12" nzMd="6" nzXl="4">
            <nz-card [nzTitle]="'corporate_insurance.kpi.claims_reserve' | translate">
              @for (reserve of data.claims_reserve; track reserve.currency) {
                <nz-statistic
                  [nzValue]="reserve.reserve | money: reserve.currency"
                  [nzTitle]="reserve.currency"
                ></nz-statistic>
              } @empty {
                <nz-statistic nzValue="—"></nz-statistic>
              }
            </nz-card>
          </div>

          <div nz-col nzXs="24" nzXl="12">
            <nz-card [nzTitle]="'corporate_insurance.kpi.deadlines' | translate">
              <div nz-row [nzGutter]="[8, 8]">
                @for (bucket of buckets; track bucket.key) {
                  <div nz-col nzXs="12" nzMd="6">
                    <nz-statistic
                      [nzValue]="data.cancellation_deadlines[bucket.key]"
                      [nzTitle]="bucket.label | translate"
                    ></nz-statistic>
                  </div>
                }
              </div>
            </nz-card>
          </div>
          <div nz-col nzXs="24" nzXl="12">
            <nz-card [nzTitle]="'corporate_insurance.kpi.expected_indemnity' | translate">
              @for (reserve of data.claims_reserve; track reserve.currency) {
                <nz-statistic
                  [nzValue]="reserve.expected_indemnity | money: reserve.currency"
                  [nzTitle]="reserve.currency"
                ></nz-statistic>
              } @empty {
                <nz-statistic nzValue="—"></nz-statistic>
              }
            </nz-card>
          </div>
        </div>

        <nz-card
          class="deadlines"
          [nzTitle]="'corporate_insurance.label.upcoming_deadlines' | translate"
        >
          @if (data.upcoming_policies.length === 0) {
            <nz-empty
              [nzNotFoundContent]="'corporate_insurance.label.no_alerts' | translate"
            ></nz-empty>
          } @else {
            <nz-table
              #table
              nzSize="small"
              [nzData]="data.upcoming_policies"
              [nzShowPagination]="false"
              nzTableLayout="auto"
            >
              <thead>
                <tr>
                  <th scope="col">{{ 'corporate_insurance.label.policy_number' | translate }}</th>
                  <th scope="col">{{ 'corporate_insurance.label.insurer' | translate }}</th>
                  <th scope="col">{{ 'corporate_insurance.label.notice_deadline' | translate }}</th>
                  <th scope="col">
                    {{ 'corporate_insurance.label.days_to_deadline' | translate }}
                  </th>
                  <th scope="col">
                    {{ 'corporate_insurance.label.days_to_expiration' | translate }}
                  </th>
                  <th scope="col">{{ 'corporate_insurance.label.tacit_renewal' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (policy of table.data; track policy.policy_id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/corporate-insurance/policies', policy.policy_id]">{{
                        policy.policy_number
                      }}</a>
                    </td>
                    <td>{{ policy.insurer_name }}</td>
                    <td>{{ policy.notice_deadline }}</td>
                    <td>
                      <nz-tag [nzColor]="color(policy.alert_level, policy.lapsed)">
                        @if (policy.lapsed) {
                          {{ 'corporate_insurance.label.lapsed' | translate }}
                        } @else {
                          {{ policy.days_to_deadline }}
                          {{ 'corporate_insurance.label.days' | translate }}
                        }
                      </nz-tag>
                    </td>
                    <td>{{ policy.days_to_expiration }}</td>
                    <td>
                      @if (policy.tacit_renewal) {
                        <nz-tag
                          nzColor="volcano"
                          [title]="'corporate_insurance.label.tacit_renewal_warning' | translate"
                        >
                          {{ 'corporate_insurance.label.yes' | translate }}
                        </nz-tag>
                      } @else {
                        {{ 'corporate_insurance.label.no' | translate }}
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-card>
      }
    </nz-spin>

    <app-ci-uncovered-assets-drawer
      [open]="gapOpen()"
      (closed)="gapOpen.set(false)"
      (assigned)="onAssigned()"
    />
  `,
  styles: `
    .banner {
      display: block;
      margin-bottom: 16px;
    }
    .deadlines {
      margin-top: 16px;
    }
  `,
})
export class InsuranceDashboardComponent implements OnInit {
  protected readonly store = inject(DashboardStore);

  protected readonly gapOpen = signal(false);
  protected readonly color = alertColor;
  protected readonly enumKey = enumKey;
  protected readonly amountOf = amountOf;
  protected readonly buckets = [
    { key: '90', label: 'corporate_insurance.kpi.deadline_90' },
    { key: '60', label: 'corporate_insurance.kpi.deadline_60' },
    { key: '30', label: 'corporate_insurance.kpi.deadline_30' },
    { key: 'lapsed', label: 'corporate_insurance.kpi.deadline_lapsed' },
  ] as const;

  ngOnInit(): void {
    void this.store.load();
  }

  protected onAssigned(): void {
    this.gapOpen.set(false);
    void this.store.load();
  }
}
