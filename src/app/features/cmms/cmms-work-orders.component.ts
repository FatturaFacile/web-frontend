import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CMMS_PRIORITIES,
  CMMS_WO_STATUSES,
  CMMS_WO_TYPES,
  CmmsPriority,
  CmmsWorkOrder,
  CmmsWorkOrderStatus,
  CmmsWorkOrderType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CmmsBreakdownModalComponent } from './cmms-breakdown-modal.component';
import { CmmsAssetSelectComponent, CmmsUserSelectComponent } from './cmms-selects.component';
import { CmmsWorkOrdersStore } from './cmms.stores';
import {
  activeFilters,
  isOverdue,
  isoDate,
  priorityColor,
  workOrderStatusColor,
} from './cmms.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Work orders: list and status board with the filters, the new order form and the quick "report breakdown" modal. */
@Component({
  selector: 'app-cmms-work-orders',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsAssetSelectComponent,
    CmmsBreakdownModalComponent,
    CmmsUserSelectComponent,
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CmmsWorkOrdersStore],
  styleUrl: './cmms.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CMMS_WORK_ORDERS' | translate"
      [subtitle]="'CMMS.UI.work_orders_hint' | translate"
    >
      <button
        nz-button
        nzDanger
        type="button"
        header-actions
        data-test="report-breakdown"
        (click)="breakdownOpen.set(true)"
      >
        {{ 'CMMS.UI.report_breakdown' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-wo"
        (click)="newOpen.set(true)"
      >
        {{ 'CMMS.UI.new_work_order' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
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
        <span>{{ 'CMMS.UI.col_status' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-status" [(ngModel)]="filterStatus">
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CMMS.V.WO_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'CMMS.UI.col_priority' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-priority" [(ngModel)]="filterPriority">
          @for (value of priorities; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CMMS.V.PRIORITY.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'CMMS.UI.col_type' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-type" [(ngModel)]="filterType">
          @for (value of types; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CMMS.V.WO_TYPE.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <div class="field">
        <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
        <app-cmms-asset-select
          testId="filter-asset"
          [value]="filterAsset"
          (valueChange)="filterAsset = $event"
        />
      </div>
      <div class="field">
        <span>{{ 'CMMS.UI.assignee' | translate }}</span>
        <app-cmms-user-select
          testId="filter-assignee"
          [value]="filterAssignee"
          (valueChange)="filterAssignee = $event"
        />
      </div>
      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
      <label nz-checkbox data-test="filter-overdue" [(ngModel)]="filterOverdue">{{
        'CMMS.UI.only_overdue' | translate
      }}</label>
      <button nz-button type="button" data-test="apply" (click)="reload(1)">
        {{ 'CMMS.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'CMMS.UI.tab_list' | translate">
          <ng-template nz-tab>
            <nz-table
              nzSize="small"
              data-test="wo-table"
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
                  <th>{{ 'CMMS.UI.col_number' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_title' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_asset' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_type' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_priority' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_status' | translate }}</th>
                  <th>{{ 'CMMS.UI.col_due_date' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (order of store.items(); track order.id) {
                  <tr>
                    <td>
                      <a [routerLink]="['/cmms/work-orders', order.id]" data-test="wo-link">{{
                        order.number
                      }}</a>
                    </td>
                    <td>{{ order.title }}</td>
                    <td>{{ order.asset?.code }} {{ order.asset?.name }}</td>
                    <td>{{ 'CMMS.V.WO_TYPE.' + order.type | translate }}</td>
                    <td>
                      <nz-tag [nzColor]="priorityColor(order.priority)">{{
                        'CMMS.V.PRIORITY.' + order.priority | translate
                      }}</nz-tag>
                    </td>
                    <td>
                      <nz-tag [nzColor]="workOrderStatusColor(order.status)">{{
                        'CMMS.V.WO_STATUS.' + order.status | translate
                      }}</nz-tag>
                    </td>
                    <td [class.error-text]="late(order)">
                      {{ order.due_date ? (order.due_date | date: 'dd/MM/yyyy') : '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'CMMS.UI.tab_board' | translate">
          <ng-template nz-tab>
            <div class="board" data-test="wo-board">
              @for (status of boardStatuses; track status) {
                <nz-card
                  nzSize="small"
                  class="board-column"
                  [nzTitle]="
                    ('CMMS.V.WO_STATUS.' + status | translate) +
                    ' (' +
                    (store.byStatus()[status]?.length ?? 0) +
                    ')'
                  "
                >
                  @for (order of store.byStatus()[status] ?? []; track order.id) {
                    <a class="board-card" [routerLink]="['/cmms/work-orders', order.id]">
                      <strong>{{ order.number }}</strong>
                      <span>{{ order.title }}</span>
                      <nz-tag [nzColor]="priorityColor(order.priority)">{{
                        'CMMS.V.PRIORITY.' + order.priority | translate
                      }}</nz-tag>
                    </a>
                  }
                </nz-card>
              }
            </div>
          </ng-template>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <app-cmms-breakdown-modal [(visible)]="breakdownOpen" (reported)="onReported($event)" />

    <nz-modal
      nzWidth="680px"
      [nzVisible]="newOpen()"
      [nzTitle]="'CMMS.UI.new_work_order' | translate"
      [nzOkText]="'CMMS.UI.save' | translate"
      [nzCancelText]="'CMMS.UI.cancel' | translate"
      [nzOkDisabled]="newForm.invalid"
      (nzOnOk)="create()"
      (nzOnCancel)="newOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (modalError(); as text) {
          <nz-alert
            class="feedback"
            data-test="wo-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text | translate"
          ></nz-alert>
        }
        <form class="form-grid" [formGroup]="newForm" data-test="wo-form">
          <div class="field wide">
            <span>{{ 'CMMS.UI.col_asset' | translate }}</span>
            <app-cmms-asset-select
              testId="wo-asset"
              [value]="newForm.controls.asset_id.value"
              (valueChange)="newForm.controls.asset_id.setValue($event ?? '')"
            />
          </div>
          <label class="field wide">
            <span>{{ 'CMMS.UI.col_title' | translate }}</span>
            <input nz-input formControlName="title" data-test="wo-title" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_type' | translate }}</span>
            <nz-select formControlName="type">
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.WO_TYPE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_priority' | translate }}</span>
            <nz-select formControlName="priority">
              @for (value of priorities; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CMMS.V.PRIORITY.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.scheduled_for' | translate }}</span>
            <nz-date-picker formControlName="scheduled_for" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.col_due_date' | translate }}</span>
            <nz-date-picker formControlName="due_date" />
          </label>
          <div class="field wide">
            <span>{{ 'CMMS.UI.assignee' | translate }}</span>
            <app-cmms-user-select
              testId="wo-assignee"
              [value]="newForm.controls.assigned_to_user_id.value"
              (valueChange)="newForm.controls.assigned_to_user_id.setValue($event)"
            />
          </div>
          <label class="field wide">
            <span>{{ 'CMMS.UI.description' | translate }}</span>
            <textarea nz-input rows="3" formControlName="description"></textarea>
          </label>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class CmmsWorkOrdersComponent implements OnInit {
  protected readonly store = inject(CmmsWorkOrdersStore);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly statuses = CMMS_WO_STATUSES;
  protected readonly priorities = CMMS_PRIORITIES;
  protected readonly types = CMMS_WO_TYPES;
  protected readonly boardStatuses = CMMS_WO_STATUSES.filter((status) => status !== 'cancelled');
  protected readonly priorityColor = priorityColor;
  protected readonly workOrderStatusColor = workOrderStatusColor;

  protected filterSearch = '';
  protected filterStatus: CmmsWorkOrderStatus | null = null;
  protected filterPriority: CmmsPriority | null = null;
  protected filterType: CmmsWorkOrderType | null = null;
  protected filterAsset: string | null = null;
  protected filterAssignee: string | null = null;
  protected filterOverdue = false;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly breakdownOpen = signal(false);
  protected readonly newOpen = signal(false);
  protected readonly modalError = signal<string | null>(null);

  protected readonly newForm = this.fb.group({
    asset_id: ['', Validators.required],
    title: ['', Validators.required],
    type: ['corrective' as CmmsWorkOrderType],
    priority: ['normal' as CmmsPriority],
    scheduled_for: new FormControl<Date | null>(null),
    due_date: new FormControl<Date | null>(null),
    assigned_to_user_id: new FormControl<string | null>(null),
    description: [''],
  });

  ngOnInit(): void {
    void this.reload(1);
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(
      activeFilters({
        search: this.filterSearch.trim(),
        status: this.filterStatus ?? undefined,
        priority: this.filterPriority ?? undefined,
        type: this.filterType ?? undefined,
        asset_id: this.filterAsset ?? undefined,
        assigned_to_user_id: this.filterAssignee ?? undefined,
        overdue: this.filterOverdue ? true : undefined,
        page,
      }),
    );
  }

  protected late(order: CmmsWorkOrder): boolean {
    return isOverdue(order.due_date, order.status);
  }

  protected onReported(order: CmmsWorkOrder): void {
    this.feedback.set({ type: 'success', key: 'CMMS.UI.breakdown_reported', text: null });
    void this.router.navigate(['/cmms/work-orders', order.id]);
  }

  protected async create(): Promise<void> {
    const value = this.newForm.getRawValue();
    const outcome = await this.store.create({
      asset_id: value.asset_id,
      title: value.title.trim(),
      type: value.type,
      priority: value.priority,
      scheduled_for: value.scheduled_for ? isoDate(value.scheduled_for) : null,
      due_date: value.due_date ? isoDate(value.due_date) : null,
      assigned_to_user_id: value.assigned_to_user_id,
      description: value.description.trim() === '' ? null : value.description.trim(),
    });

    if (!outcome.ok || outcome.value === null) {
      this.modalError.set(outcome.problem?.detail ?? 'CMMS.UI.save_error');
      return;
    }

    this.newOpen.set(false);
    this.modalError.set(null);
    this.newForm.reset();
    await this.router.navigate(['/cmms/work-orders', outcome.value.id]);
  }
}
