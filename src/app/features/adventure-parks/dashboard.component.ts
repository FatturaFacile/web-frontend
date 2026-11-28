import { Component, computed, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ApPpeAlertItem } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { alertTagColor, todayParam } from './adventure-parks.util';
import { DashboardStore } from './dashboard.store';
import { SlotMatrixComponent } from './slot-matrix.component';

/**
 * Operations dashboard of the park: the live capacity matrix of the slots (harnesses left per size), the visitors on the
 * course and the compliance alerts (PPE past its life or inspection, the daily pre-opening check of the course).
 */
@Component({
  selector: 'app-ap-dashboard',
  imports: [
    FormsModule,
    PageHeaderComponent,
    RouterLink,
    SlotMatrixComponent,
    TranslatePipe,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzSpinModule,
    NzStatisticModule,
    NzTagModule,
  ],
  providers: [DashboardStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.ADVENTURE_PARKS_DASHBOARD' | translate"></app-page-header>

    <div class="toolbar">
      <label class="field" for="ap-dashboard-date">
        <span>{{ 'adventureParks.field.date' | translate }}</span>
        <nz-date-picker
          nzId="ap-dashboard-date"
          [ngModel]="selectedDate()"
          [nzAllowClear]="false"
          (ngModelChange)="onDate($event)"
        ></nz-date-picker>
      </label>
      <button nz-button type="button" data-test="refresh" (click)="store.load()">
        {{ 'adventureParks.action.refresh' | translate }}
      </button>
    </div>

    @if (store.error(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        data-test="error"
        [nzMessage]="key | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dashboard) {
        <div class="summary">
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'adventureParks.summary.ticketsToday' | translate"
              [nzValue]="dashboard.tickets_today"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'adventureParks.summary.onCourse' | translate"
              [nzValue]="dashboard.on_course_count"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" [class.warn]="dashboard.alerts.expired_blocked > 0">
            <nz-statistic
              [nzTitle]="'adventureParks.summary.expiredBlocked' | translate"
              [nzValue]="dashboard.alerts.expired_blocked"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" [class.warn]="dashboard.alerts.inspection_overdue > 0">
            <nz-statistic
              [nzTitle]="'adventureParks.summary.inspectionOverdue' | translate"
              [nzValue]="dashboard.alerts.inspection_overdue"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'adventureParks.summary.expiringSoon' | translate"
              [nzValue]="dashboard.alerts.expiring_soon"
            ></nz-statistic>
          </nz-card>
        </div>

        @if (!dashboard.alerts.daily_check_done) {
          <nz-alert
            class="feedback"
            nzType="warning"
            nzShowIcon
            data-test="daily-check-missing"
            [nzMessage]="'adventureParks.alert.DAILY_CHECK_MISSING' | translate"
            [nzDescription]="dailyCheckAction"
          ></nz-alert>
          <ng-template #dailyCheckAction>
            <a routerLink="/adventure-parks/ppe" [queryParams]="{ tab: 'daily-check' }">{{
              'adventureParks.action.openDailyCheck' | translate
            }}</a>
          </ng-template>
        } @else {
          <nz-badge
            nzStatus="success"
            data-test="daily-check-done"
            [nzText]="'adventureParks.dailyCheck.done' | translate"
          ></nz-badge>
        }

        <nz-card class="block" [nzTitle]="'adventureParks.matrix.title' | translate" nzSize="small">
          <app-ap-slot-matrix [slots]="dashboard.slots"></app-ap-slot-matrix>
        </nz-card>
      }

      @if (store.alerts(); as alerts) {
        @if (alerts.items.length > 0) {
          <nz-card
            class="block"
            [nzTitle]="'adventureParks.alerts.title' | translate"
            nzSize="small"
          >
            <ul class="alerts" data-test="alerts">
              @for (item of topAlerts(alerts.items); track $index) {
                <li>
                  <nz-tag [nzColor]="color(item.type)">{{
                    'adventureParks.alert.' + item.type | translate
                  }}</nz-tag>
                  <strong>{{ item.serial_code }}</strong>
                  @if (item.category) {
                    <span class="muted">{{
                      'adventureParks.category.' + item.category | translate
                    }}</span>
                  }
                </li>
              }
            </ul>
          </nz-card>
        }
      }
    </nz-spin>
  `,
  styles: `
    .summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .warn {
      border-color: var(--ant-warning-color, #faad14);
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .block {
      margin-top: 16px;
      display: block;
    }
    .alerts {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class DashboardComponent implements OnInit {
  protected readonly store = inject(DashboardStore);
  protected readonly selectedDate = computed(() => new Date(`${this.store.date()}T00:00:00`));

  ngOnInit(): void {
    void this.store.load();
  }

  protected onDate(value: Date | null): void {
    void this.store.setDate(todayParam(value ?? new Date()));
  }

  protected color(type: string): string {
    return alertTagColor(type);
  }

  protected topAlerts(items: ApPpeAlertItem[]): ApPpeAlertItem[] {
    return items.slice(0, 20);
  }
}
