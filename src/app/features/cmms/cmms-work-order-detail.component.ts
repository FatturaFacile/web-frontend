import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import {
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CmmsWorkOrder, CmmsWorkOrderStatus, CmmsWorkOrderTask } from '@core';
import { PageHeaderComponent, RecordAttachmentsComponent, TranslatePipe } from '@shared';
import {
  CmmsProductSelectComponent,
  CmmsUserSelectComponent,
  CmmsWarehouseSelectComponent,
} from './cmms-selects.component';
import { CmmsWorkOrderDetailStore } from './cmms.stores';
import {
  CmmsOutcome,
  elapsedMinutes,
  formatMinutes,
  isoDate,
  isoDateTime,
  openTimeLog,
  priorityColor,
  workOrderStatusColor,
} from './cmms.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Work order detail: status workflow (only the next states the API allows), assignment, repair timer and time logs, checklist execution, spare parts consumption,
 * failure analysis (failure mode, root cause, resolution) and the attachments.
 */
@Component({
  selector: 'app-cmms-work-order-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CmmsProductSelectComponent,
    CmmsUserSelectComponent,
    CmmsWarehouseSelectComponent,
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzProgressModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RecordAttachmentsComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CmmsWorkOrderDetailStore],
  styleUrl: './cmms.scss',
  template: `
    @if (store.order(); as order) {
      <app-page-header
        [title]="order.number + ' — ' + order.title"
        [subtitle]="'PAGE_TITLE.CMMS_WORK_ORDER_DETAIL' | translate"
      >
        <a nz-button header-actions routerLink="/cmms/work-orders" data-test="back">{{
          'CMMS.UI.back' | translate
        }}</a>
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

      <nz-spin [nzSpinning]="store.loading()">
        <div class="detail-head">
          <div>
            <nz-tag [nzColor]="workOrderStatusColor(order.status)" data-test="wo-status">{{
              'CMMS.V.WO_STATUS.' + order.status | translate
            }}</nz-tag>
            <nz-tag [nzColor]="priorityColor(order.priority)">{{
              'CMMS.V.PRIORITY.' + order.priority | translate
            }}</nz-tag>
            <nz-tag>{{ 'CMMS.V.WO_TYPE.' + order.type | translate }}</nz-tag>
            @if (order.asset) {
              <span>{{ order.asset.code }} — {{ order.asset.name }}</span>
            }
          </div>
          <div class="row-actions" data-test="transitions">
            @for (next of store.transitions(); track next) {
              <button
                nz-button
                type="button"
                [nzType]="next === 'cancelled' ? 'default' : 'primary'"
                [nzDanger]="next === 'cancelled'"
                [attr.data-test]="'transition-' + next"
                (click)="beginTransition(next)"
              >
                {{ 'CMMS.V.WO_TRANSITION.' + next | translate }}
              </button>
            }
          </div>
        </div>

        <div class="kpi-grid">
          <nz-card nzSize="small" data-test="kpi-downtime">
            <nz-statistic
              [nzTitle]="'CMMS.UI.downtime' | translate"
              [nzValue]="formatMinutes(order.downtime_minutes)"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'CMMS.UI.labor_time' | translate"
              [nzValue]="formatMinutes(order.labor_minutes)"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'CMMS.UI.parts_cost' | translate"
              [nzValue]="(order.parts_cost ?? 0 | number: '1.2-2') ?? ''"
            ></nz-statistic>
          </nz-card>
          <nz-card nzSize="small" data-test="kpi-total-cost">
            <nz-statistic
              [nzTitle]="'CMMS.UI.kpi_total_cost' | translate"
              [nzValue]="(order.total_cost ?? 0 | number: '1.2-2') ?? ''"
            ></nz-statistic>
          </nz-card>
        </div>

        <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="wo-details">
          <nz-descriptions-item [nzTitle]="'CMMS.UI.failed_at' | translate">{{
            order.failed_at ? (order.failed_at | date: 'dd/MM/yyyy HH:mm') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.scheduled_for' | translate">{{
            order.scheduled_for ? (order.scheduled_for | date: 'dd/MM/yyyy') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.started_at' | translate">{{
            order.started_at ? (order.started_at | date: 'dd/MM/yyyy HH:mm') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.restored_at' | translate">{{
            order.restored_at ? (order.restored_at | date: 'dd/MM/yyyy HH:mm') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.completed_at' | translate">{{
            order.completed_at ? (order.completed_at | date: 'dd/MM/yyyy HH:mm') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.col_due_date' | translate">{{
            order.due_date ? (order.due_date | date: 'dd/MM/yyyy') : '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.symptom' | translate" [nzSpan]="2">{{
            order.symptom ?? '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.failure_mode' | translate">{{
            order.failure_mode ?? '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.root_cause' | translate">{{
            order.root_cause ?? '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.resolution_notes' | translate" [nzSpan]="2">{{
            order.resolution_notes ?? '—'
          }}</nz-descriptions-item>
          <nz-descriptions-item [nzTitle]="'CMMS.UI.description' | translate" [nzSpan]="2">{{
            order.description ?? '—'
          }}</nz-descriptions-item>
        </nz-descriptions>

        <h4 class="section-title">{{ 'CMMS.UI.analysis' | translate }}</h4>
        <form class="form-grid" [formGroup]="analysisForm" data-test="analysis-form">
          <label class="field">
            <span>{{ 'CMMS.UI.failure_mode' | translate }}</span>
            <input nz-input formControlName="failure_mode" data-test="analysis-failure-mode" />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.root_cause' | translate }}</span>
            <input nz-input formControlName="root_cause" data-test="analysis-root-cause" />
          </label>
          <label class="field wide">
            <span>{{ 'CMMS.UI.resolution_notes' | translate }}</span>
            <textarea nz-input rows="2" formControlName="resolution_notes"></textarea>
          </label>
          <div class="wide">
            <button
              nz-button
              type="button"
              data-test="analysis-save"
              (click)="saveAnalysis(order.id)"
            >
              {{ 'CMMS.UI.save' | translate }}
            </button>
          </div>
        </form>

        <h4 class="section-title">{{ 'CMMS.UI.assignment' | translate }}</h4>
        <div class="toolbar">
          <div class="field">
            <span>{{ 'CMMS.UI.assignee' | translate }}</span>
            <app-cmms-user-select
              testId="detail-assignee"
              [value]="assignee()"
              (valueChange)="assignee.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'CMMS.UI.scheduled_for' | translate }}</span>
            <nz-date-picker [ngModel]="scheduled()" (ngModelChange)="scheduled.set($event)" />
          </label>
          <button nz-button type="button" data-test="assign" (click)="assign(order.id)">
            {{ 'CMMS.UI.assign' | translate }}
          </button>
        </div>

        <h4 class="section-title">{{ 'CMMS.UI.timer' | translate }}</h4>
        <div class="totals" data-test="timer">
          @if (runningLog(); as log) {
            <nz-tag nzColor="orange" data-test="timer-running">{{
              'CMMS.UI.timer_running' | translate: { minutes: elapsed() }
            }}</nz-tag>
            <button
              nz-button
              nzDanger
              type="button"
              data-test="timer-stop"
              (click)="run(store.stopTimer(order.id), 'CMMS.UI.timer_stopped')"
            >
              {{ 'CMMS.UI.timer_stop' | translate }}
            </button>
            <span class="hint">{{ log.started_at | date: 'HH:mm' }}</span>
          } @else {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="timer-start"
              (click)="run(store.startTimer(order.id), 'CMMS.UI.timer_started')"
            >
              {{ 'CMMS.UI.timer_start' | translate }}
            </button>
          }
        </div>
        <nz-table
          nzSize="small"
          data-test="time-logs"
          [nzData]="order.time_logs ?? []"
          [nzShowPagination]="false"
          [nzNoResult]="'CMMS.UI.empty' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'CMMS.UI.started_at' | translate }}</th>
              <th>{{ 'CMMS.UI.ended_at' | translate }}</th>
              <th class="num">{{ 'CMMS.UI.minutes' | translate }}</th>
              <th>{{ 'CMMS.UI.notes' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (log of order.time_logs ?? []; track log.id) {
              <tr>
                <td>{{ log.started_at | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td>{{ log.ended_at ? (log.ended_at | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                <td class="num">{{ log.minutes ?? '—' }}</td>
                <td>{{ log.notes ?? '' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="toolbar">
          <label class="field">
            <span>{{ 'CMMS.UI.started_at' | translate }}</span>
            <nz-date-picker
              nzShowTime
              [ngModel]="logStart()"
              (ngModelChange)="logStart.set($event)"
              data-test="log-start"
            />
          </label>
          <label class="field">
            <span>{{ 'CMMS.UI.ended_at' | translate }}</span>
            <nz-date-picker
              nzShowTime
              [ngModel]="logEnd()"
              (ngModelChange)="logEnd.set($event)"
              data-test="log-end"
            />
          </label>
          <button
            nz-button
            type="button"
            data-test="log-add"
            [disabled]="logStart() === null || logEnd() === null"
            (click)="addLog(order.id)"
          >
            {{ 'CMMS.UI.add_time_log' | translate }}
          </button>
        </div>

        <h4 class="section-title">
          {{ 'CMMS.UI.checklist' | translate }}
          @if (store.checklistTotal() > 0) {
            <span class="hint">({{ store.checklistDone() }}/{{ store.checklistTotal() }})</span>
          }
        </h4>
        @if (store.checklistTotal() > 0) {
          <nz-progress nzSize="small" [nzPercent]="checklistPercent()"></nz-progress>
        }
        <nz-table
          nzSize="small"
          data-test="checklist"
          [nzData]="order.tasks ?? []"
          [nzShowPagination]="false"
          [nzNoResult]="'CMMS.UI.empty' | translate"
        >
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'CMMS.UI.col_title' | translate }}</th>
              <th>{{ 'CMMS.UI.col_type' | translate }}</th>
              <th>{{ 'CMMS.UI.task_result' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (task of order.tasks ?? []; track task.id) {
              <tr [attr.data-test]="'task-' + task.id">
                <td>{{ task.sequence }}</td>
                <td>
                  {{ task.title }}
                  @if (task.is_required) {
                    <nz-tag nzColor="red">{{ 'CMMS.UI.task_required' | translate }}</nz-tag>
                  }
                  @if (
                    task.task_type === 'measurement' &&
                    (task.min_value !== null || task.max_value !== null)
                  ) {
                    <span class="hint"
                      >[{{ task.min_value ?? '' }} … {{ task.max_value ?? '' }}
                      {{ task.unit ?? '' }}]</span
                    >
                  }
                </td>
                <td>{{ 'CMMS.V.TASK_TYPE.' + task.task_type | translate }}</td>
                <td>
                  @switch (task.task_type) {
                    @case ('boolean') {
                      <input
                        type="checkbox"
                        [checked]="draftBoolean(task)"
                        (change)="setDraft(task.id, $any($event.target).checked)"
                      />
                    }
                    @case ('measurement') {
                      <nz-input-number
                        [ngModel]="draftNumber(task)"
                        (ngModelChange)="setDraft(task.id, $event)"
                      />
                    }
                    @default {
                      <input
                        nz-input
                        [value]="draftText(task)"
                        (input)="setDraft(task.id, $any($event.target).value)"
                      />
                    }
                  }
                </td>
                <td>
                  @if (task.completed_at) {
                    <nz-tag [nzColor]="task.is_ok === false ? 'red' : 'green'">
                      {{
                        (task.is_ok === false ? 'CMMS.UI.out_of_range' : 'CMMS.UI.task_done')
                          | translate
                      }}
                    </nz-tag>
                  }
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="task-save"
                    (click)="saveTask(order.id, task)"
                  >
                    {{ 'CMMS.UI.save' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h4 class="section-title">{{ 'CMMS.UI.parts_consumption' | translate }}</h4>
        <nz-table
          nzSize="small"
          data-test="parts"
          [nzData]="order.parts ?? []"
          [nzShowPagination]="false"
          [nzNoResult]="'CMMS.UI.empty' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'CMMS.UI.col_product' | translate }}</th>
              <th class="num">{{ 'CMMS.UI.qty_planned' | translate }}</th>
              <th class="num">{{ 'CMMS.UI.qty_consumed' | translate }}</th>
              <th class="num">{{ 'CMMS.UI.unit_cost' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (part of order.parts ?? []; track part.id) {
              <tr>
                <td>{{ part.product?.sku }} — {{ part.product?.name }}</td>
                <td class="num">{{ part.quantity_planned | number: '1.0-3' }}</td>
                <td class="num">{{ part.quantity_consumed | number: '1.0-3' }}</td>
                <td class="num">{{ part.unit_cost ?? 0 | number: '1.2-2' }}</td>
                <td>
                  @if (part.quantity_consumed < part.quantity_planned) {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      data-test="consume"
                      (click)="consume(order.id, part.id)"
                    >
                      {{ 'CMMS.UI.consume' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <div class="toolbar">
          <div class="field">
            <span>{{ 'CMMS.UI.col_product' | translate }}</span>
            <app-cmms-product-select
              testId="part-product"
              [value]="partProduct()"
              (valueChange)="partProduct.set($event)"
            />
          </div>
          <div class="field">
            <span>{{ 'CMMS.UI.warehouse' | translate }}</span>
            <app-cmms-warehouse-select
              testId="part-warehouse"
              [value]="partWarehouse()"
              (valueChange)="partWarehouse.set($event)"
            />
          </div>
          <label class="field">
            <span>{{ 'CMMS.UI.col_qty' | translate }}</span>
            <nz-input-number
              [nzMin]="0"
              [ngModel]="partQuantity()"
              (ngModelChange)="partQuantity.set($event ?? 1)"
              data-test="part-qty"
            />
          </label>
          <button
            nz-button
            type="button"
            data-test="part-add"
            [disabled]="partProduct() === null || partWarehouse() === null"
            (click)="addPart(order.id)"
          >
            {{ 'CMMS.UI.add_part' | translate }}
          </button>
        </div>

        <h4 class="section-title">{{ 'CMMS.UI.attachments' | translate }}</h4>
        <app-record-attachments attachableType="cmms_work_order" [attachableId]="order.id" />
      </nz-spin>

      <nz-modal
        nzWidth="560px"
        [nzVisible]="transitionTo() !== null"
        [nzTitle]="'CMMS.UI.transition_title' | translate"
        [nzOkText]="'CMMS.UI.confirm' | translate"
        [nzCancelText]="'CMMS.UI.cancel' | translate"
        (nzOnOk)="confirmTransition(order.id)"
        (nzOnCancel)="transitionTo.set(null)"
      >
        <ng-container *nzModalContent>
          @if (modalError(); as text) {
            <nz-alert
              class="feedback"
              data-test="transition-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="text | translate"
            ></nz-alert>
          }
          @if (transitionTo(); as target) {
            <p>
              {{ 'CMMS.UI.transition_to' | translate }}:
              <strong>{{ 'CMMS.V.WO_STATUS.' + target | translate }}</strong>
            </p>
          }
          <form class="form-grid" [formGroup]="transitionForm" data-test="transition-form">
            @if (transitionTo() === 'completed') {
              <label class="field wide">
                <span>{{ 'CMMS.UI.restored_at' | translate }}</span>
                <nz-date-picker nzShowTime formControlName="restored_at" />
              </label>
              <label class="field wide">
                <span>{{ 'CMMS.UI.failure_mode' | translate }}</span>
                <input nz-input formControlName="failure_mode" />
              </label>
              <label class="field wide">
                <span>{{ 'CMMS.UI.root_cause' | translate }}</span>
                <input nz-input formControlName="root_cause" data-test="transition-root-cause" />
              </label>
              <label class="field wide">
                <span>{{ 'CMMS.UI.resolution_notes' | translate }}</span>
                <textarea nz-input rows="2" formControlName="resolution_notes"></textarea>
              </label>
            }
            <label class="field wide">
              <span>{{ 'CMMS.UI.notes' | translate }}</span>
              <textarea nz-input rows="2" formControlName="notes"></textarea>
            </label>
          </form>
        </ng-container>
      </nz-modal>
    } @else if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CMMS.UI.load_error' | translate)"
      ></nz-alert>
    } @else {
      <nz-spin nzSpinning></nz-spin>
    }
  `,
})
export class CmmsWorkOrderDetailComponent implements OnInit {
  protected readonly store = inject(CmmsWorkOrderDetailStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** Route parameter `:id`. */
  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly formatMinutes = formatMinutes;
  protected readonly priorityColor = priorityColor;
  protected readonly workOrderStatusColor = workOrderStatusColor;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly modalError = signal<string | null>(null);
  protected readonly transitionTo = signal<CmmsWorkOrderStatus | null>(null);
  protected readonly assignee = signal<string | null>(null);
  protected readonly scheduled = signal<Date | null>(null);
  protected readonly logStart = signal<Date | null>(null);
  protected readonly logEnd = signal<Date | null>(null);
  protected readonly partProduct = signal<string | null>(null);
  protected readonly partWarehouse = signal<string | null>(null);
  protected readonly partQuantity = signal(1);
  private readonly drafts = signal<Record<string, boolean | number | string | null>>({});
  private readonly now = signal(new Date());

  protected readonly runningLog = computed(() => openTimeLog(this.store.order()?.time_logs));
  protected readonly elapsed = computed(() => {
    const log = this.runningLog();
    return log === null ? 0 : elapsedMinutes(log.started_at, this.now());
  });
  protected readonly checklistPercent = computed(() => {
    const total = this.store.checklistTotal();
    return total === 0 ? 0 : Math.round((this.store.checklistDone() / total) * 100);
  });

  protected readonly analysisForm = this.fb.group({
    failure_mode: [''],
    root_cause: [''],
    resolution_notes: [''],
  });

  protected readonly transitionForm = this.fb.group({
    notes: [''],
    failure_mode: [''],
    root_cause: [''],
    resolution_notes: [''],
    restored_at: new FormControl<Date | null>(null),
  });

  constructor() {
    const timer = setInterval(() => this.now.set(new Date()), 30000);
    this.destroyRef.onDestroy(() => clearInterval(timer));

    effect(() => {
      const order = this.store.order();
      if (order !== null) {
        this.analysisForm.patchValue({
          failure_mode: order.failure_mode ?? '',
          root_cause: order.root_cause ?? '',
          resolution_notes: order.resolution_notes ?? '',
        });
        this.assignee.set(order.assigned_to_user_id);
      }
    });
  }

  ngOnInit(): void {
    void this.store.load(this.id);
  }

  protected async run(
    work: Promise<CmmsOutcome<CmmsWorkOrder>>,
    successKey: string,
  ): Promise<void> {
    const outcome = await work;
    this.notify(outcome.ok, successKey, outcome.problem?.detail ?? null);
  }

  private notify(ok: boolean, successKey: string, detail: string | null): void {
    this.feedback.set(
      ok
        ? { type: 'success', key: successKey, text: null }
        : { type: 'error', key: 'CMMS.UI.save_error', text: detail },
    );
  }

  protected beginTransition(target: CmmsWorkOrderStatus): void {
    this.modalError.set(null);
    this.transitionForm.reset({ restored_at: target === 'completed' ? new Date() : null });
    this.transitionTo.set(target);
  }

  protected async confirmTransition(id: string): Promise<void> {
    const target = this.transitionTo();
    if (target === null) {
      return;
    }
    const value = this.transitionForm.getRawValue();
    const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim());
    const outcome = await this.store.transition(id, {
      to: target,
      notes: blank(value.notes),
      ...(target === 'completed'
        ? {
            root_cause: blank(value.root_cause),
            resolution_notes: blank(value.resolution_notes),
            failure_mode: blank(value.failure_mode),
            restored_at: isoDateTime(value.restored_at),
          }
        : {}),
    });

    if (!outcome.ok) {
      this.modalError.set(outcome.problem?.detail ?? 'CMMS.UI.save_error');
      return;
    }

    this.transitionTo.set(null);
    this.notify(true, 'CMMS.UI.transitioned', null);
  }

  protected async saveAnalysis(id: string): Promise<void> {
    const value = this.analysisForm.getRawValue();
    const blank = (text: string): string | null => (text.trim() === '' ? null : text.trim());
    const outcome = await this.store.update(id, {
      failure_mode: blank(value.failure_mode),
      root_cause: blank(value.root_cause),
      resolution_notes: blank(value.resolution_notes),
    });
    this.notify(outcome.ok, 'CMMS.UI.saved', outcome.problem?.detail ?? null);
  }

  protected async assign(id: string): Promise<void> {
    const date = this.scheduled();
    const outcome = await this.store.assign(id, {
      assigned_to_user_id: this.assignee(),
      scheduled_for: date ? isoDate(date) : null,
    });
    this.notify(outcome.ok, 'CMMS.UI.assigned', outcome.problem?.detail ?? null);
  }

  protected async addLog(id: string): Promise<void> {
    const start = this.logStart();
    const end = this.logEnd();
    if (start === null || end === null) {
      return;
    }
    const outcome = await this.store.addTimeLog(id, {
      started_at: start.toISOString(),
      ended_at: end.toISOString(),
    });
    if (outcome.ok) {
      this.logStart.set(null);
      this.logEnd.set(null);
    }
    this.notify(outcome.ok, 'CMMS.UI.saved', outcome.problem?.detail ?? null);
  }

  protected setDraft(taskId: string, value: boolean | number | string | null): void {
    this.drafts.update((current) => ({ ...current, [taskId]: value }));
  }

  protected draftBoolean(task: CmmsWorkOrderTask): boolean {
    const draft = this.drafts()[task.id];
    return typeof draft === 'boolean' ? draft : (task.result_boolean ?? false);
  }

  protected draftNumber(task: CmmsWorkOrderTask): number | null {
    const draft = this.drafts()[task.id];
    return typeof draft === 'number' ? draft : task.result_value;
  }

  protected draftText(task: CmmsWorkOrderTask): string {
    const draft = this.drafts()[task.id];
    return typeof draft === 'string' ? draft : (task.result_text ?? '');
  }

  protected async saveTask(id: string, task: CmmsWorkOrderTask): Promise<void> {
    const payload =
      task.task_type === 'boolean'
        ? { result_boolean: this.draftBoolean(task) }
        : task.task_type === 'measurement'
          ? { result_value: this.draftNumber(task) }
          : { result_text: this.draftText(task) };
    const outcome = await this.store.saveTaskResult(id, task.id, payload);
    this.notify(outcome.ok, 'CMMS.UI.saved', outcome.problem?.detail ?? null);
  }

  protected async addPart(id: string): Promise<void> {
    const product = this.partProduct();
    const warehouse = this.partWarehouse();
    if (product === null || warehouse === null) {
      return;
    }
    const outcome = await this.store.addPart(id, {
      product_id: product,
      warehouse_id: warehouse,
      quantity: this.partQuantity(),
    });
    if (outcome.ok) {
      this.partProduct.set(null);
      this.partQuantity.set(1);
    }
    this.notify(outcome.ok, 'CMMS.UI.saved', outcome.problem?.detail ?? null);
  }

  protected async consume(id: string, partId: string): Promise<void> {
    const outcome = await this.store.consumePart(id, partId);
    this.notify(outcome.ok, 'CMMS.UI.part_consumed', outcome.problem?.detail ?? null);
  }
}
