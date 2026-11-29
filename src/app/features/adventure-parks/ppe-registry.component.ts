import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AP_PPE_CATEGORIES, AP_PPE_SIZES, AP_PPE_STATUSES, ApPpe, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  ADVENTURE_PARKS_MODULE,
  alertTagColor,
  lifespanColor,
  ppeTagColor,
} from './adventure-parks.util';
import { DailyCheckFormComponent } from './daily-check-form.component';
import { PpeBatchModalComponent } from './ppe-batch-modal.component';
import { PpeInspectionDrawerComponent } from './ppe-inspection-drawer.component';
import { PpeStore } from './ppe.store';

const TABS = ['registry', 'daily-check', 'alerts'] as const;

/**
 * PPE registry (EN 15567 / EN 365): every harness, lanyard, carabiner, pulley, absorber, helmet and course cable with its
 * lifecycle (share of the manufacturer lifespan used, remaining days, rental cycles), the inspection history and the form to
 * record inspections, the creation of a batch, the daily pre-opening check of the course and the compliance alerts.
 */
@Component({
  selector: 'app-ap-ppe-registry',
  imports: [
    FormsModule,
    DailyCheckFormComponent,
    PageHeaderComponent,
    PpeBatchModalComponent,
    PpeInspectionDrawerComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [PpeStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.ADVENTURE_PARKS_PPE' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        data-test="error"
        [nzMessage]="key | translate"
      ></nz-alert>
    }

    <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
      <nz-tab [nzTitle]="'adventureParks.ppe.tabRegistry' | translate">
        <div class="toolbar">
          <label class="field" for="ap-ppe-category">
            <span>{{ 'adventureParks.field.category' | translate }}</span>
            <nz-select
              nzId="ap-ppe-category"
              nzAllowClear
              [nzPlaceHolder]="'adventureParks.action.all' | translate"
              [ngModel]="store.filters().category ?? null"
              (ngModelChange)="store.setFilters({ category: $event ?? null })"
            >
              @for (value of categories; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.category.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-ppe-size">
            <span>{{ 'adventureParks.field.size' | translate }}</span>
            <nz-select
              nzId="ap-ppe-size"
              nzAllowClear
              [nzPlaceHolder]="'adventureParks.action.all' | translate"
              [ngModel]="store.filters().size ?? null"
              (ngModelChange)="store.setFilters({ size: $event ?? null })"
            >
              @for (value of sizes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.size.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-ppe-status">
            <span>{{ 'adventureParks.field.status' | translate }}</span>
            <nz-select
              nzId="ap-ppe-status"
              nzAllowClear
              [nzPlaceHolder]="'adventureParks.action.all' | translate"
              [ngModel]="store.filters().status ?? null"
              (ngModelChange)="store.setFilters({ status: $event ?? null })"
            >
              @for (value of statuses; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.ppeStatus.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field search" for="ap-ppe-search">
            <span>{{ 'adventureParks.action.search' | translate }}</span>
            <input
              id="ap-ppe-search"
              nz-input
              data-test="search"
              [ngModel]="store.filters().search ?? ''"
              (ngModelChange)="store.setFilters({ search: $event })"
            />
          </label>
          @if (canWrite()) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="new-batch"
              (click)="batchOpen.set(true)"
            >
              {{ 'adventureParks.batch.open' | translate }}
            </button>
          }
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #table
            nzSize="small"
            nzShowSizeChanger
            [nzData]="store.items()"
            [nzPageSize]="20"
            [nzNoResult]="'adventureParks.ppe.empty' | translate"
            data-test="ppe-table"
          >
            <thead>
              <tr>
                <th>{{ 'adventureParks.field.serialCode' | translate }}</th>
                <th>{{ 'adventureParks.field.category' | translate }}</th>
                <th>{{ 'adventureParks.field.size' | translate }}</th>
                <th>{{ 'adventureParks.field.status' | translate }}</th>
                <th>{{ 'adventureParks.ppe.lifespan' | translate }}</th>
                <th class="num">{{ 'adventureParks.field.cycles' | translate }}</th>
                <th>{{ 'adventureParks.field.nextInspectionDue' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr [attr.data-test]="'ppe-' + row.id">
                  <td>
                    <strong>{{ row.serial_code }}</strong>
                    <span class="muted">{{ row.brand }} {{ row.model }}</span>
                  </td>
                  <td>{{ 'adventureParks.category.' + row.category | translate }}</td>
                  <td>{{ 'adventureParks.size.' + row.size | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(row)">{{
                      'adventureParks.ppeStatus.' + row.status | translate
                    }}</nz-tag>
                    @if (row.blocked_reason) {
                      <nz-tag nzColor="red">{{
                        'adventureParks.blockReason.' + row.blocked_reason | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td class="lifespan">
                    <nz-progress
                      nzSize="small"
                      [nzPercent]="percent(row)"
                      [nzStatus]="lifespanStatus(row)"
                      [attr.data-test]="'lifespan-' + row.id"
                    ></nz-progress>
                    @if (row.lifespan_remaining_days !== null) {
                      <span class="muted">{{
                        'adventureParks.ppe.remainingDays'
                          | translate: { days: row.lifespan_remaining_days }
                      }}</span>
                    }
                  </td>
                  <td class="num">{{ row.rental_cycle_count }}</td>
                  <td>{{ row.next_inspection_due_date }}</td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'inspections-' + row.id"
                      (click)="selected.set(row)"
                    >
                      {{ 'adventureParks.inspection.open' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'adventureParks.ppe.tabDailyCheck' | translate">
        @if (store.lookups()) {
          <app-ap-daily-check-form></app-ap-daily-check-form>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'adventureParks.ppe.tabAlerts' | translate">
        @if (store.alerts(); as alerts) {
          @if (!alerts.daily_check_done_today) {
            <nz-alert
              class="feedback"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'adventureParks.alert.DAILY_CHECK_MISSING' | translate"
            ></nz-alert>
          }
          <nz-table
            #alertTable
            nzSize="small"
            [nzData]="alerts.items"
            [nzShowPagination]="false"
            [nzNoResult]="'adventureParks.alerts.empty' | translate"
            data-test="alerts-table"
          >
            <thead>
              <tr>
                <th>{{ 'adventureParks.field.alertType' | translate }}</th>
                <th>{{ 'adventureParks.field.serialCode' | translate }}</th>
                <th>{{ 'adventureParks.field.category' | translate }}</th>
                <th>{{ 'adventureParks.field.dueDate' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of alertTable.data; track $index) {
                <tr>
                  <td>
                    <nz-tag [nzColor]="alertColor(item.type)">{{
                      'adventureParks.alert.' + item.type | translate
                    }}</nz-tag>
                  </td>
                  <td>{{ item.serial_code }}</td>
                  <td>
                    @if (item.category) {
                      {{ 'adventureParks.category.' + item.category | translate }}
                    }
                  </td>
                  <td>{{ item.due_date }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-tab>
    </nz-tabs>

    <app-ap-ppe-batch-modal
      [visible]="batchOpen()"
      (closed)="batchOpen.set(false)"
    ></app-ap-ppe-batch-modal>
    <app-ap-ppe-inspection-drawer
      [ppe]="selected()"
      (closed)="selected.set(null)"
    ></app-ap-ppe-inspection-drawer>
  `,
  styles: `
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
      min-width: 140px;
      font-size: 12px;
    }
    .field.search {
      min-width: 200px;
    }
    .feedback {
      margin-bottom: 12px;
    }
    .num {
      text-align: right;
    }
    .lifespan {
      min-width: 180px;
    }
    .muted {
      display: block;
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class PpeRegistryComponent implements OnInit {
  protected readonly store = inject(PpeStore);
  private readonly route = inject(ActivatedRoute);
  private readonly permissions = inject(PermissionsService);

  protected readonly categories = AP_PPE_CATEGORIES;
  protected readonly sizes = AP_PPE_SIZES;
  protected readonly statuses = AP_PPE_STATUSES;
  protected readonly tab = signal(
    Math.max(
      TABS.indexOf(
        (this.route.snapshot.queryParamMap.get('tab') ?? 'registry') as (typeof TABS)[number],
      ),
      0,
    ),
  );
  protected readonly batchOpen = signal(false);
  protected readonly selected = signal<ApPpe | null>(null);

  ngOnInit(): void {
    void this.store.loadLookups();
    void this.store.load();
    void this.store.loadAlerts();
    void this.store.loadDailyCheck();
  }

  protected canWrite(): boolean {
    return this.permissions.canWrite(ADVENTURE_PARKS_MODULE);
  }

  protected statusColor(ppe: ApPpe): string {
    return ppeTagColor(ppe);
  }

  protected percent(ppe: ApPpe): number {
    return Math.min(Math.round(ppe.lifespan_percent_used ?? 0), 100);
  }

  protected lifespanStatus(ppe: ApPpe): 'success' | 'normal' | 'exception' | 'active' {
    const color = lifespanColor(ppe.lifespan_percent_used);
    return color === 'warning' ? 'normal' : color;
  }

  protected alertColor(type: string): string {
    return alertTagColor(type);
  }
}
