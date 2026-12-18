import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_WO_KINDS,
  QMC_WO_PRIORITIES,
  QMC_WO_STATUSES,
  QmcApiService,
  QmcCompleteWorkOrderPayload,
  QmcPlantAsset,
  QmcWoKind,
  QmcWoPriority,
  QmcWorkOrder,
  QmcWorkOrderPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE, QmcWorkOrdersStore } from './qmc.stores';
import {
  colorOf,
  isWorkOrderOpen,
  numberOrNull,
  PRIORITY_COLORS,
  QmcOutcome,
  qmcLabel,
  splitList,
  textOrNull,
  uuidOrNull,
  WO_STATUS_COLORS,
  workOrderActions,
} from './qmc.util';

type Mode = 'create' | 'edit';

/** Work orders: table or Kanban board, filters, and the drawer to create one and to execute it (tasks, downtime, parts, technicians, completion and verification). */
@Component({
  selector: 'app-qmc-work-orders',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [QmcWorkOrdersStore],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_WORK_ORDERS' | translate"
      [subtitle]="'QMC.UI.workOrders.subtitle' | translate"
    >
      <button nz-button nzType="primary" data-test="new-wo" (click)="openCreate()">
        {{ 'QMC.UI.workOrders.new' | translate }}
      </button>
    </app-page-header>

    <div class="toolbar">
      <div
        class="inline-row"
        role="group"
        [attr.aria-label]="'QMC.UI.common.view' | translate"
        data-test="view-toggle"
      >
        <button
          nz-button
          type="button"
          data-test="view-table"
          [nzType]="store.view() === 'table' ? 'primary' : 'default'"
          [attr.aria-pressed]="store.view() === 'table'"
          (click)="store.setView('table')"
        >
          {{ 'QMC.UI.workOrders.viewTable' | translate }}
        </button>
        <button
          nz-button
          type="button"
          data-test="view-board"
          [nzType]="store.view() === 'board' ? 'primary' : 'default'"
          [attr.aria-pressed]="store.view() === 'board'"
          (click)="store.setView('board')"
        >
          {{ 'QMC.UI.workOrders.viewBoard' | translate }}
        </button>
      </div>
      <label class="field">
        <span>{{ 'QMC.UI.common.search' | translate }}</span>
        <input
          nz-input
          [ngModel]="store.filters().q ?? ''"
          (ngModelChange)="store.applyFilters({ q: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.workOrders.kind' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="store.filters().kind ?? null"
          (ngModelChange)="store.applyFilters({ kind: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (kind of kinds; track kind) {
            <nz-option [nzValue]="kind" [nzLabel]="label('WO_KIND', kind) | translate"></nz-option>
          }
        </nz-select>
      </label>
      @if (store.view() === 'table') {
        <label class="field">
          <span>{{ 'QMC.UI.common.status' | translate }}</span>
          <nz-select
            nzAllowClear
            [ngModel]="store.filters().status ?? null"
            (ngModelChange)="store.applyFilters({ status: $event })"
            [nzPlaceHolder]="'QMC.UI.common.all' | translate"
          >
            @for (status of statuses; track status) {
              <nz-option
                [nzValue]="status"
                [nzLabel]="label('WO_STATUS', status) | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
      }
      <label class="field">
        <span>{{ 'QMC.UI.workOrders.priority' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="store.filters().priority ?? null"
          (ngModelChange)="store.applyFilters({ priority: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (priority of priorities; track priority) {
            <nz-option
              [nzValue]="priority"
              [nzLabel]="label('PRIORITY', priority) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.workOrders.asset' | translate }}</span>
        <nz-select
          nzAllowClear
          nzShowSearch
          [ngModel]="store.filters().asset_id ?? null"
          (ngModelChange)="store.applyFilters({ asset_id: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (asset of assets(); track asset.asset_id) {
            <nz-option
              [nzValue]="asset.asset_id"
              [nzLabel]="asset.code + ' - ' + asset.name"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.from' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().from ?? ''"
          (ngModelChange)="store.applyFilters({ from: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.to' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().to ?? ''"
          (ngModelChange)="store.applyFilters({ to: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.overdue' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="store.filters().overdue ?? null"
          (ngModelChange)="store.applyFilters({ overdue: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          <nz-option [nzValue]="true" [nzLabel]="'QMC.UI.common.yes' | translate"></nz-option>
        </nz-select>
      </label>
    </div>

    @if (store.error() !== null) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="store.error() || ('QMC.UI.common.error' | translate)"
      ></nz-alert>
    }

    @if (store.view() === 'table') {
      <nz-card>
        <nz-table
          #table
          [nzData]="store.items()"
          [nzLoading]="store.loading()"
          nzSize="small"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="pageSize"
          (nzPageIndexChange)="onPageChange($event)"
        >
          <thead>
            <tr>
              <th>{{ 'QMC.UI.common.number' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.titleField' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.asset' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.kind' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.priority' | translate }}</th>
              <th>{{ 'QMC.UI.common.status' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.scheduled' | translate }}</th>
              <th>{{ 'QMC.UI.workOrders.tasks' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.work_order_number }}</td>
                <td>{{ row.title ?? row.problem_description ?? '-' }}</td>
                <td>{{ row.asset?.code }} {{ row.asset?.name }}</td>
                <td>{{ label('WO_KIND', row.kind) | translate }}</td>
                <td>
                  <nz-tag [nzColor]="priorityColor(row.priority)">{{
                    label('PRIORITY', row.priority) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="statusColor(row.status)">{{
                    label('WO_STATUS', row.status) | translate
                  }}</nz-tag>
                </td>
                <td>
                  {{ row.scheduled_date ?? '-' }}
                  @if (row.is_overdue) {
                    <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
                  }
                </td>
                <td>{{ row.tasks_done }} / {{ row.tasks_total }}</td>
                <td>
                  <button
                    nz-button
                    nzType="link"
                    data-test="open-wo"
                    (click)="openWorkOrder(row.id)"
                  >
                    {{ 'QMC.UI.common.open' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!store.loading() && store.items().length === 0 && store.error() === null) {
          <nz-empty
            data-test="empty"
            [nzNotFoundContent]="'QMC.UI.workOrders.empty' | translate"
          ></nz-empty>
        }
      </nz-card>
    } @else {
      <div class="board" data-test="board">
        @for (status of statuses; track status) {
          <section class="board-column" [attr.aria-label]="label('WO_STATUS', status) | translate">
            <h3>
              <span>{{ label('WO_STATUS', status) | translate }}</span>
              <nz-tag>{{ (store.board()[status] ?? []).length }}</nz-tag>
            </h3>
            @for (card of store.board()[status] ?? []; track card.id) {
              <button
                type="button"
                class="board-card"
                data-test="board-card"
                (click)="openWorkOrder(card.id)"
              >
                <strong>{{ card.work_order_number }}</strong>
                <div>{{ card.title ?? card.problem_description ?? '' }}</div>
                <div class="badges">
                  <nz-tag [nzColor]="priorityColor(card.priority)">{{
                    label('PRIORITY', card.priority) | translate
                  }}</nz-tag>
                  <nz-tag>{{ label('WO_KIND', card.kind) | translate }}</nz-tag>
                  @if (card.is_overdue) {
                    <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
                  }
                </div>
                <div class="hint">{{ card.asset?.code }} {{ card.asset?.name }}</div>
              </button>
            }
          </section>
        }
      </div>
    }

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="900"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        @if (workspaceError() !== null) {
          <nz-alert
            class="feedback"
            data-test="workspace-error"
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="workspaceError() || ('QMC.UI.common.error' | translate)"
            (nzOnClose)="workspaceError.set(null)"
          ></nz-alert>
        }

        @if (store.selected(); as wo) {
          <div class="inline-row drawer-section" data-test="wo-header">
            <nz-tag [nzColor]="statusColor(wo.status)">{{
              label('WO_STATUS', wo.status) | translate
            }}</nz-tag>
            <nz-tag [nzColor]="priorityColor(wo.priority)">{{
              label('PRIORITY', wo.priority) | translate
            }}</nz-tag>
            <nz-tag>{{ label('WO_KIND', wo.kind) | translate }}</nz-tag>
            <span>{{ wo.asset?.code }} {{ wo.asset?.name }}</span>
            @if (wo.is_overdue) {
              <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
            }
            <span class="spacer"></span>
            @if (actions().start) {
              <label class="inline-row">
                <nz-switch
                  [ngModel]="stopsAsset()"
                  (ngModelChange)="stopsAsset.set($event)"
                ></nz-switch>
                <span>{{ 'QMC.UI.workOrders.stopsAsset' | translate }}</span>
              </label>
              <button
                nz-button
                nzType="primary"
                data-test="start"
                [nzLoading]="store.saving()"
                (click)="run(store.start(wo.id, stopsAsset()))"
              >
                {{ 'QMC.UI.workOrders.start' | translate }}
              </button>
            }
            @if (actions().waitParts) {
              <button
                nz-button
                data-test="wait-parts"
                [nzLoading]="store.saving()"
                (click)="run(store.waitForParts(wo.id))"
              >
                {{ 'QMC.UI.workOrders.waitParts' | translate }}
              </button>
            }
            @if (actions().verify) {
              <button
                nz-button
                nzType="primary"
                data-test="verify"
                [nzLoading]="store.saving()"
                (click)="run(store.verify(wo.id))"
              >
                {{ 'QMC.UI.workOrders.verify' | translate }}
              </button>
            }
            @if (actions().cancel) {
              <button
                nz-button
                nzDanger
                nz-popconfirm
                [nzPopconfirmTitle]="'QMC.UI.workOrders.cancelConfirm' | translate"
                (nzOnConfirm)="run(store.cancel(wo.id))"
              >
                {{ 'QMC.UI.workOrders.cancel' | translate }}
              </button>
            }
          </div>

          <nz-progress
            class="drawer-section"
            [nzPercent]="progress(wo)"
            nzSize="small"
            [attr.aria-label]="'QMC.UI.workOrders.tasks' | translate"
          ></nz-progress>

          <h3>{{ 'QMC.UI.workOrders.tasks' | translate }}</h3>
          <ul class="plain-list drawer-section" data-test="tasks">
            @for (task of wo.tasks ?? []; track task.id) {
              <li class="inline-row">
                <label>
                  <input
                    type="checkbox"
                    data-test="task-toggle"
                    [checked]="task.is_done"
                    [disabled]="!actions().tasks || store.saving()"
                    (change)="run(store.toggleTask(wo.id, task.id))"
                  />
                  {{ task.title }}
                </label>
                @if (task.is_required) {
                  <nz-tag nzColor="orange">{{
                    'QMC.UI.plansCmms.requiredTask' | translate
                  }}</nz-tag>
                }
              </li>
            }
          </ul>
          @if ((wo.tasks ?? []).length === 0) {
            <p class="hint">{{ 'QMC.UI.workOrders.noTasks' | translate }}</p>
          }
          @if (wo.required_tasks_pending > 0 && actions().complete) {
            <nz-alert
              class="feedback"
              nzType="warning"
              nzShowIcon
              [nzMessage]="
                ('QMC.UI.workOrders.requiredPending' | translate) + ': ' + wo.required_tasks_pending
              "
            ></nz-alert>
          }

          @if (actions().tasks) {
            <h3>{{ 'QMC.UI.workOrders.downtime' | translate }}</h3>
            <form
              class="inline-row drawer-section"
              [formGroup]="downtimeForm"
              (ngSubmit)="logDowntime()"
              data-test="downtime-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.minutes' | translate }}</span>
                <input
                  nz-input
                  type="number"
                  min="1"
                  max="525600"
                  formControlName="minutes"
                  data-test="downtime-minutes"
                />
              </label>
              <button
                nz-button
                type="submit"
                data-test="log-downtime"
                [disabled]="downtimeForm.invalid || store.saving()"
              >
                {{ 'QMC.UI.workOrders.logDowntime' | translate }}
              </button>
              <span class="hint"
                >{{ 'QMC.UI.workOrders.downtimeTotal' | translate }}: {{ wo.downtime_hours ?? 0 }} h
                ({{ wo.manual_downtime_minutes }} min)</span
              >
            </form>

            <h3>{{ 'QMC.UI.workOrders.parts' | translate }}</h3>
            <form
              class="inline-row"
              [formGroup]="partForm"
              (ngSubmit)="consumePart()"
              data-test="part-form"
            >
              <label class="field">
                <span>{{ 'QMC.UI.assets.productId' | translate }} *</span>
                <input
                  nz-input
                  formControlName="product_id"
                  maxlength="36"
                  data-test="part-product"
                />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.common.quantity' | translate }} *</span>
                <input
                  nz-input
                  type="number"
                  min="0"
                  step="any"
                  formControlName="quantity"
                  data-test="part-quantity"
                />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.warehouseId' | translate }}</span>
                <input nz-input formControlName="warehouse_id" maxlength="36" />
              </label>
              <button
                nz-button
                type="submit"
                data-test="consume-part"
                [disabled]="partForm.invalid || store.saving()"
              >
                {{ 'QMC.UI.workOrders.consumePart' | translate }}
              </button>
            </form>
          }
          @if ((wo.parts ?? []).length > 0) {
            <nz-table
              [nzData]="wo.parts ?? []"
              nzSize="small"
              [nzShowPagination]="false"
              data-test="parts"
            >
              <thead>
                <tr>
                  <th>{{ 'QMC.UI.workOrders.part' | translate }}</th>
                  <th class="num">{{ 'QMC.UI.common.quantity' | translate }}</th>
                  <th class="num">{{ 'QMC.UI.workOrders.totalCost' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (part of wo.parts ?? []; track part.id) {
                  <tr>
                    <td>{{ part.product_name ?? part.product_id }}</td>
                    <td class="num">{{ part.quantity }}</td>
                    <td class="num">{{ part.total_cost }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }

        <form
          class="stack drawer-section"
          [formGroup]="detailsForm"
          (ngSubmit)="saveDetails()"
          data-test="details-form"
        >
          <h3>{{ 'QMC.UI.workOrders.details' | translate }}</h3>
          <fieldset class="stack" [disabled]="mode() === 'edit' && !editable()">
            <div class="form-grid">
              @if (mode() === 'create') {
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.asset' | translate }} *</span>
                  <nz-select
                    formControlName="asset_id"
                    nzShowSearch
                    [nzPlaceHolder]="'QMC.UI.plansCmms.selectAsset' | translate"
                    data-test="wo-asset"
                  >
                    @for (asset of assets(); track asset.asset_id) {
                      <nz-option
                        [nzValue]="asset.asset_id"
                        [nzLabel]="asset.code + ' - ' + asset.name"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.kind' | translate }} *</span>
                  <nz-select formControlName="kind" data-test="wo-kind">
                    @for (kind of kinds; track kind) {
                      <nz-option
                        [nzValue]="kind"
                        [nzLabel]="label('WO_KIND', kind) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
              }
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.titleField' | translate }}</span>
                <input nz-input formControlName="title" maxlength="200" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.priority' | translate }}</span>
                <nz-select formControlName="priority">
                  @for (priority of priorities; track priority) {
                    <nz-option
                      [nzValue]="priority"
                      [nzLabel]="label('PRIORITY', priority) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.scheduled' | translate }}</span>
                <input nz-input type="date" formControlName="scheduled_date" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.estimatedCost' | translate }}</span>
                <input nz-input type="number" min="0" step="any" formControlName="estimated_cost" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.technician' | translate }}</span>
                <input
                  nz-input
                  formControlName="assigned_technician_id"
                  maxlength="36"
                  data-test="wo-technician"
                />
                @if (detailsForm.controls.assigned_technician_id.invalid) {
                  <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
                }
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.technicians' | translate }}</span>
                <input nz-input formControlName="technician_ids" />
                <span class="hint">{{ 'QMC.UI.workOrders.techniciansHint' | translate }}</span>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.stopsAsset' | translate }}</span>
                <nz-switch formControlName="stops_asset"></nz-switch>
              </label>
              <label class="field wide">
                <span>{{ 'QMC.UI.workOrders.problem' | translate }}</span>
                <textarea
                  nz-input
                  rows="2"
                  formControlName="problem_description"
                  maxlength="5000"
                  data-test="wo-problem"
                ></textarea>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.failureCode' | translate }}</span>
                <input nz-input formControlName="failure_code" maxlength="60" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.symptom' | translate }}</span>
                <input nz-input formControlName="symptom" maxlength="5000" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.cause' | translate }}</span>
                <input nz-input formControlName="cause" maxlength="5000" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.workOrders.remedy' | translate }}</span>
                <input nz-input formControlName="remedy" maxlength="5000" />
              </label>
              @if (mode() === 'create') {
                <label class="field wide">
                  <span>{{ 'QMC.UI.workOrders.initialTasks' | translate }}</span>
                  <textarea
                    nz-input
                    rows="3"
                    formControlName="tasks"
                    data-test="wo-tasks"
                  ></textarea>
                  <span class="hint">{{ 'QMC.UI.workOrders.initialTasksHint' | translate }}</span>
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.draft' | translate }}</span>
                  <nz-switch formControlName="draft"></nz-switch>
                </label>
              }
            </div>
          </fieldset>
          @if (formError() !== null) {
            <nz-alert
              data-test="form-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
          @if (mode() === 'create' || editable()) {
            <div class="inline-row">
              <button
                nz-button
                nzType="primary"
                type="submit"
                data-test="save-wo"
                [nzLoading]="store.saving()"
                [disabled]="
                  detailsForm.invalid ||
                  store.saving() ||
                  (mode() === 'create' && detailsForm.controls.asset_id.value === '')
                "
              >
                {{ 'QMC.UI.common.save' | translate }}
              </button>
            </div>
          }
        </form>

        @if (store.selected(); as wo) {
          @if (actions().complete) {
            <form
              class="panel stack"
              [formGroup]="completeForm"
              (ngSubmit)="complete()"
              data-test="complete-form"
            >
              <h3>{{ 'QMC.UI.workOrders.completeTitle' | translate }}</h3>
              <div class="form-grid">
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.laborCost' | translate }}</span>
                  <input nz-input type="number" min="0" step="any" formControlName="labor_cost" />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.partsCost' | translate }}</span>
                  <input nz-input type="number" min="0" step="any" formControlName="parts_cost" />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.externalCost' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="external_service_cost"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.downtimeHours' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="downtime_hours"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.meterReading' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="meter_reading"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.conditionAfter' | translate }}</span>
                  <input nz-input formControlName="condition_after_maintenance" maxlength="40" />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.workOrders.capitalize' | translate }}</span>
                  <nz-switch formControlName="capitalize_as_upgrade"></nz-switch>
                </label>
                <label class="field wide">
                  <span>{{ 'QMC.UI.workOrders.resolution' | translate }}</span>
                  <textarea
                    nz-input
                    rows="2"
                    formControlName="resolution_notes"
                    maxlength="5000"
                    data-test="resolution"
                  ></textarea>
                </label>
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="complete"
                  [nzLoading]="store.saving()"
                  [disabled]="
                    completeForm.invalid || store.saving() || wo.required_tasks_pending > 0
                  "
                >
                  {{ 'QMC.UI.workOrders.complete' | translate }}
                </button>
              </div>
            </form>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcWorkOrdersComponent implements OnInit {
  readonly store = inject(QmcWorkOrdersStore);
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly kinds = QMC_WO_KINDS;
  readonly statuses = QMC_WO_STATUSES;
  readonly priorities = QMC_WO_PRIORITIES;
  readonly label = qmcLabel;

  readonly assets = signal<QmcPlantAsset[]>([]);
  readonly drawerOpen = signal(false);
  readonly mode = signal<Mode>('create');
  readonly stopsAsset = signal(false);
  readonly workspaceError = signal<string | null>(null);
  readonly formError = signal<string | null>(null);

  readonly actions = computed(() => workOrderActions(this.store.selected()?.status));
  readonly editable = computed(() => isWorkOrderOpen(this.store.selected()?.status));

  readonly detailsForm = this.fb.group({
    asset_id: [''],
    kind: ['corrective' as QmcWoKind],
    title: [''],
    priority: ['medium' as QmcWoPriority],
    scheduled_date: [''],
    estimated_cost: this.fb.control<number | null>(0, [Validators.min(0)]),
    assigned_technician_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    technician_ids: [''],
    stops_asset: [false],
    problem_description: [''],
    failure_code: [''],
    symptom: [''],
    cause: [''],
    remedy: [''],
    tasks: [''],
    draft: [false],
  });

  readonly downtimeForm = this.fb.group({
    minutes: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(1),
      Validators.max(525600),
    ]),
  });

  readonly partForm = this.fb.group({
    product_id: ['', [Validators.required, Validators.pattern(/^[0-9a-fA-F-]{36}$/)]],
    quantity: this.fb.control<number | null>(null, [Validators.required, Validators.min(0.0001)]),
    warehouse_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
  });

  readonly completeForm = this.fb.group({
    labor_cost: this.fb.control<number | null>(0, [Validators.min(0)]),
    parts_cost: this.fb.control<number | null>(null, [Validators.min(0)]),
    external_service_cost: this.fb.control<number | null>(0, [Validators.min(0)]),
    downtime_hours: this.fb.control<number | null>(null, [Validators.min(0)]),
    meter_reading: this.fb.control<number | null>(null, [Validators.min(0)]),
    condition_after_maintenance: [''],
    capitalize_as_upgrade: [false],
    resolution_notes: [''],
  });

  ngOnInit(): void {
    void this.store.load();
    this.api.listAssets({ per_page: 100 }).subscribe({
      next: (page) => this.assets.set(page.items),
      error: () => this.assets.set([]),
    });
    const intent = this.route.snapshot.queryParamMap.get('new');
    if (intent) {
      this.openCreate(intent === 'breakdown' ? 'breakdown' : 'corrective');
    }
  }

  onPageChange(page: number): void {
    if (page === (this.store.meta()?.current_page ?? this.store.filters().page ?? 1)) {
      return;
    }
    void this.store.applyFilters({ page });
  }

  statusColor(status: string): string {
    return colorOf(WO_STATUS_COLORS, status);
  }

  priorityColor(priority: string): string {
    return colorOf(PRIORITY_COLORS, priority);
  }

  progress(wo: QmcWorkOrder): number {
    return wo.tasks_total === 0 ? 0 : Math.round((wo.tasks_done / wo.tasks_total) * 100);
  }

  drawerTitle(): string {
    return this.mode() === 'create'
      ? 'QMC.UI.workOrders.new'
      : (this.store.selected()?.work_order_number ?? '');
  }

  // --- Open ---

  openCreate(kind: QmcWoKind = 'corrective'): void {
    this.mode.set('create');
    this.store.select(null);
    this.formError.set(null);
    this.workspaceError.set(null);
    this.detailsForm.reset({
      asset_id: '',
      kind,
      title: '',
      priority: kind === 'breakdown' ? 'high' : 'medium',
      scheduled_date: '',
      estimated_cost: 0,
      assigned_technician_id: '',
      technician_ids: '',
      stops_asset: kind === 'breakdown',
      problem_description: '',
      failure_code: '',
      symptom: '',
      cause: '',
      remedy: '',
      tasks: '',
      draft: false,
    });
    this.drawerOpen.set(true);
  }

  async openWorkOrder(id: string): Promise<void> {
    const outcome = await this.store.open(id);
    if (outcome.ok && outcome.data) {
      this.mode.set('edit');
      this.workspaceError.set(null);
      this.formError.set(null);
      this.fill(outcome.data);
      this.drawerOpen.set(true);
    } else {
      this.notifier.outcome(outcome);
    }
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
    this.store.select(null);
  }

  private fill(wo: QmcWorkOrder): void {
    this.stopsAsset.set(wo.stops_asset);
    this.detailsForm.reset({
      asset_id: wo.asset_id,
      kind: wo.kind,
      title: wo.title ?? '',
      priority: wo.priority,
      scheduled_date: wo.scheduled_date ?? '',
      estimated_cost: wo.estimated_cost ?? 0,
      assigned_technician_id: wo.assigned_technician_id ?? '',
      technician_ids: '',
      stops_asset: wo.stops_asset,
      problem_description: wo.problem_description ?? '',
      failure_code: wo.failure_code ?? '',
      symptom: wo.symptom ?? '',
      cause: wo.cause ?? '',
      remedy: wo.remedy ?? '',
      tasks: '',
      draft: false,
    });
    this.completeForm.reset({
      labor_cost: wo.labor_cost ?? 0,
      parts_cost: wo.parts_cost,
      external_service_cost: wo.external_service_cost ?? 0,
      downtime_hours: wo.downtime_hours,
      meter_reading: null,
      condition_after_maintenance: '',
      capitalize_as_upgrade: false,
      resolution_notes: wo.resolution_notes ?? '',
    });
  }

  // --- Writes ---

  /** Awaits a store action, keeps the refusal of the API on screen and refills the forms with the answer. */
  async run(pending: Promise<QmcOutcome<QmcWorkOrder>>): Promise<void> {
    const outcome = await pending;
    this.workspaceError.set(outcome.ok ? null : outcome.error);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.fill(outcome.data);
    }
  }

  /** The body of the create and update calls. */
  detailsPayload(): QmcWorkOrderPayload {
    const value = this.detailsForm.getRawValue();
    const technicianIds = splitList(value.technician_ids).filter((id) => uuidOrNull(id) !== null);
    const payload: QmcWorkOrderPayload = {
      title: textOrNull(value.title),
      priority: value.priority,
      scheduled_date: textOrNull(value.scheduled_date),
      assigned_technician_id: uuidOrNull(value.assigned_technician_id),
      problem_description: textOrNull(value.problem_description),
      symptom: textOrNull(value.symptom),
      cause: textOrNull(value.cause),
      remedy: textOrNull(value.remedy),
      failure_code: textOrNull(value.failure_code),
      estimated_cost: numberOrNull(value.estimated_cost) ?? 0,
      stops_asset: value.stops_asset,
    };
    if (technicianIds.length > 0) {
      payload.technician_ids = technicianIds;
    }
    if (this.mode() === 'create') {
      payload.asset_id = value.asset_id;
      payload.kind = value.kind;
      payload.draft = value.draft;
      const tasks = value.tasks
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
      if (tasks.length > 0) {
        payload.tasks = tasks.map((title) => ({ title, is_required: true }));
      }
    }
    return payload;
  }

  async saveDetails(): Promise<void> {
    if (this.detailsForm.invalid) {
      return;
    }
    if (this.mode() === 'create' && this.detailsForm.controls.asset_id.value === '') {
      return;
    }
    this.formError.set(null);
    const selected = this.store.selected();
    const payload = this.detailsPayload();
    const outcome = selected
      ? await this.store.saveDetails(selected.id, payload)
      : await this.store.create(payload);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.mode.set('edit');
      this.fill(outcome.data);
    } else {
      this.formError.set(outcome.error);
    }
  }

  async logDowntime(): Promise<void> {
    const wo = this.store.selected();
    const minutes = numberOrNull(this.downtimeForm.getRawValue().minutes);
    if (wo === null || minutes === null || this.downtimeForm.invalid) {
      return;
    }
    await this.run(this.store.logDowntime(wo.id, minutes));
    this.downtimeForm.reset({ minutes: null });
  }

  async consumePart(): Promise<void> {
    const wo = this.store.selected();
    const value = this.partForm.getRawValue();
    const quantity = numberOrNull(value.quantity);
    if (wo === null || quantity === null || this.partForm.invalid) {
      return;
    }
    await this.run(
      this.store.consumePart(wo.id, {
        product_id: value.product_id.trim(),
        quantity,
        warehouse_id: uuidOrNull(value.warehouse_id),
      }),
    );
    this.partForm.reset({ product_id: '', quantity: null, warehouse_id: '' });
  }

  /** The body of the completion. */
  completePayload(): QmcCompleteWorkOrderPayload {
    const value = this.completeForm.getRawValue();
    const payload: QmcCompleteWorkOrderPayload = {
      labor_cost: numberOrNull(value.labor_cost) ?? 0,
      external_service_cost: numberOrNull(value.external_service_cost) ?? 0,
      capitalize_as_upgrade: value.capitalize_as_upgrade,
      resolution_notes: textOrNull(value.resolution_notes),
      downtime_hours: numberOrNull(value.downtime_hours),
      meter_reading: numberOrNull(value.meter_reading),
    };
    const parts = numberOrNull(value.parts_cost);
    if (parts !== null) {
      payload.parts_cost = parts;
    }
    const condition = textOrNull(value.condition_after_maintenance);
    if (condition !== null) {
      payload.condition_after_maintenance = condition;
    }
    const details = this.detailsForm.getRawValue();
    payload.cause = textOrNull(details.cause);
    payload.remedy = textOrNull(details.remedy);
    payload.failure_code = textOrNull(details.failure_code);
    return payload;
  }

  async complete(): Promise<void> {
    const wo = this.store.selected();
    if (wo === null || this.completeForm.invalid) {
      return;
    }
    await this.run(this.store.complete(wo.id, this.completePayload()));
  }
}
