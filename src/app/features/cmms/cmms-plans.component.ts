import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CMMS_TRIGGER_TYPES, CmmsPlan, CmmsTriggerType } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CmmsPlanFormComponent } from './cmms-plan-form.component';
import { CmmsReadingDrawerComponent } from './cmms-reading-drawer.component';
import { CmmsPlansStore } from './cmms.stores';
import { activeFilters, calendarStateColor, isoDate, priorityColor } from './cmms.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
  params?: Record<string, number>;
}

/** Maintenance plans: list with the trigger rules, the schedule of the due dates, the plan builder and the IoT / manual reading simulator. */
@Component({
  selector: 'app-cmms-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsPlanFormComponent,
    CmmsReadingDrawerComponent,
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CmmsPlansStore],
  styleUrl: './cmms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CMMS_PLANS' | translate"
      [subtitle]="'CMMS.UI.plans_hint' | translate"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="simulate-reading"
        (click)="readingOpen.set(true)"
      >
        {{ 'CMMS.UI.reading_simulator' | translate }}
      </button>
      <button
        nz-button
        type="button"
        header-actions
        data-test="evaluate"
        [nzLoading]="busy()"
        (click)="evaluate()"
      >
        {{ 'CMMS.UI.evaluate_now' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-plan"
        (click)="openNew()"
      >
        {{ 'CMMS.UI.new_plan' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate: notice.params ?? {})"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CMMS.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'CMMS.UI.tab_plan_list' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <label class="field grow">
              <span>{{ 'CMMS.UI.search' | translate }}</span>
              <input
                nz-input
                data-test="filter-search"
                [(ngModel)]="filterSearch"
                (keyup.enter)="reload(1)"
              />
            </label>
            <label class="field">
              <span>{{ 'CMMS.UI.col_trigger' | translate }}</span>
              <nz-select nzAllowClear data-test="filter-trigger" [(ngModel)]="filterTrigger">
                @for (value of triggers; track value) {
                  <nz-option
                    [nzValue]="value"
                    [nzLabel]="'CMMS.V.TRIGGER_TYPE.' + value | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <button nz-button type="button" data-test="apply" (click)="reload(1)">
              {{ 'CMMS.UI.search' | translate }}
            </button>
          </div>
          <nz-spin [nzSpinning]="store.loading()">
            <nz-table
              nzSize="small"
              data-test="plans-table"
              [nzData]="store.items()"
              [nzFrontPagination]="false"
              [nzTotal]="store.meta()?.total ?? store.items().length"
              [nzPageIndex]="store.meta()?.current_page ?? 1"
              [nzPageSize]="store.meta()?.per_page ?? 25"
              [nzNoResult]="'CMMS.UI.empty' | translate"
              (nzPageIndexChange)="reload($event)"
            >
              <thead>
                <tr>
                  <th>{{ 'CMMS.UI.col_code' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_name' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_asset' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_trigger' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_interval' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_next_due' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_actions' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (plan of store.items(); track plan.id) {
                  <tr>
                    <td>{{ plan.code }}</td>
                    <td>{{ plan.name }}</td>
                    <td>{{ plan.asset?.code }} {{ plan.asset?.name }}</td>
                    <td>{{ 'CMMS.V.TRIGGER_TYPE.' + plan.trigger_type | translate }}</td>
                    <td>{{ intervalOf(plan) }}</td>
                    <td>
                      {{ plan.next_due_date ? (plan.next_due_date | date: 'dd/MM/yyyy') : '—' }}
                    </td>
                    <td>
                      <nz-tag [nzColor]="plan.is_active ? 'green' : 'default'">
                        {{ (plan.is_active ? 'CMMS.UI.active' : 'CMMS.UI.inactive') | translate }}
                      </nz-tag>
                    </td>
                    <td class="row-actions">
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="generate"
                        (click)="generate(plan)"
                      >
                        {{ 'CMMS.UI.generate_wo' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        data-test="edit"
                        (click)="openEdit(plan)"
                      >
                        {{ 'CMMS.UI.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        data-test="delete"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'CMMS.UI.delete_confirm' | translate"
                        (nzOnConfirm)="remove(plan)"
                      >
                        {{ 'CMMS.UI.delete' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-spin>
        </ng-template>
      </nz-tab>

      <nz-tab [nzTitle]="'CMMS.UI.tab_calendar' | translate">
        <ng-template nz-tab>
          <div class="toolbar">
            <label class="field">
              <span>{{ 'CMMS.UI.range_from' | translate }}</span>
              <nz-date-picker data-test="calendar-from" [(ngModel)]="calendarFrom" />
            </label>
            <label class="field">
              <span>{{ 'CMMS.UI.range_to' | translate }}</span>
              <nz-date-picker data-test="calendar-to" [(ngModel)]="calendarTo" />
            </label>
            <button nz-button type="button" data-test="calendar-apply" (click)="loadCalendar()">
              {{ 'CMMS.UI.search' | translate }}
            </button>
            <span class="legend">
              <nz-tag nzColor="red" data-test="overdue-count"
                >{{ 'CMMS.V.CAL_STATE.overdue' | translate }}: {{ store.overdueCount() }}</nz-tag
              >
              <nz-tag nzColor="orange" data-test="due-count"
                >{{ 'CMMS.V.CAL_STATE.due' | translate }}: {{ store.dueCount() }}</nz-tag
              >
            </span>
          </div>
          <nz-table
            nzSize="small"
            data-test="calendar-table"
            [nzData]="store.calendar()"
            [nzShowPagination]="false"
            [nzNoResult]="'CMMS.UI.empty' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'CMMS.UI.col_due_date' | translate }}</th>
                <th>{{ 'CMMS.UI.col_plan' | translate }}</th>
                <th>{{ 'CMMS.UI.col_asset' | translate }}</th>
                <th>{{ 'CMMS.UI.col_priority' | translate }}</th>
                <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (entry of store.calendar(); track entry.plan_id + entry.due_date) {
                <tr>
                  <td>{{ entry.due_date | date: 'dd/MM/yyyy' }}</td>
                  <td>{{ entry.plan_code }} — {{ entry.plan_name }}</td>
                  <td>{{ entry.asset_code }} {{ entry.asset_name }}</td>
                  <td>
                    <nz-tag [nzColor]="priorityColor(entry.priority)">{{
                      'CMMS.V.PRIORITY.' + entry.priority | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <nz-tag [nzColor]="calendarStateColor(entry.state)">{{
                      'CMMS.V.CAL_STATE.' + entry.state | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    @if (entry.work_order_id) {
                      <a [routerLink]="['/cmms/work-orders', entry.work_order_id]">{{
                        'CMMS.UI.open_wo' | translate
                      }}</a>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </ng-template>
      </nz-tab>
    </nz-tabs>

    <app-cmms-plan-form [(visible)]="formOpen" [plan]="editing()" (saved)="onSaved()" />
    <app-cmms-reading-drawer [(visible)]="readingOpen" (recorded)="loadCalendar()" />
  `,
})
export class CmmsPlansComponent implements OnInit {
  protected readonly store = inject(CmmsPlansStore);
  private readonly router = inject(Router);

  protected readonly triggers = CMMS_TRIGGER_TYPES;
  protected readonly priorityColor = priorityColor;
  protected readonly calendarStateColor = calendarStateColor;

  protected filterSearch = '';
  protected filterTrigger: CmmsTriggerType | null = null;
  protected calendarFrom: Date | null = new Date();
  protected calendarTo: Date | null = new Date(Date.now() + 90 * 86400000);

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly readingOpen = signal(false);
  protected readonly editing = signal<CmmsPlan | null>(null);
  protected readonly busy = signal(false);

  ngOnInit(): void {
    void this.reload(1);
    void this.loadCalendar();
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(
      activeFilters({
        search: this.filterSearch.trim(),
        trigger_type: this.filterTrigger ?? undefined,
        page,
      }),
    );
  }

  protected loadCalendar(): Promise<void> {
    return this.store.loadCalendar(
      activeFilters({
        from: this.calendarFrom ? isoDate(this.calendarFrom) : undefined,
        to: this.calendarTo ? isoDate(this.calendarTo) : undefined,
      }),
    );
  }

  protected intervalOf(plan: CmmsPlan): string {
    const parts: string[] = [];
    if (plan.trigger_type !== 'usage' && plan.time_interval !== null) {
      parts.push(`${plan.time_interval} ${plan.time_unit ?? ''}`.trim());
    }
    if (plan.trigger_type !== 'time' && plan.usage_interval !== null) {
      parts.push(String(plan.usage_interval));
    }
    return parts.join(' / ');
  }

  protected openNew(): void {
    this.editing.set(null);
    this.formOpen.set(true);
  }

  protected openEdit(plan: CmmsPlan): void {
    this.editing.set(plan);
    this.formOpen.set(true);
  }

  protected onSaved(): void {
    this.feedback.set({ type: 'success', key: 'CMMS.UI.saved', text: null });
    void this.loadCalendar();
  }

  protected async remove(plan: CmmsPlan): Promise<void> {
    const outcome = await this.store.remove(plan.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'CMMS.UI.deleted', text: null }
        : { type: 'error', key: 'CMMS.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }

  protected async generate(plan: CmmsPlan): Promise<void> {
    const outcome = await this.store.generate(plan.id);
    if (outcome.ok && outcome.value !== null) {
      await this.router.navigate(['/cmms/work-orders', outcome.value.id]);
      return;
    }
    this.feedback.set({
      type: 'error',
      key: 'CMMS.UI.save_error',
      text: outcome.problem?.detail ?? null,
    });
  }

  protected async evaluate(): Promise<void> {
    this.busy.set(true);
    const outcome = await this.store.evaluate();
    this.busy.set(false);
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key: 'CMMS.UI.evaluated',
            text: null,
            params: { count: outcome.value?.count ?? 0 },
          }
        : { type: 'error', key: 'CMMS.UI.save_error', text: outcome.problem?.detail ?? null },
    );
    void this.loadCalendar();
  }
}
