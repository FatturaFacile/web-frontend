import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamCompletionModalComponent } from './eam-completion-modal.component';
import { EamDowntimeTimerComponent } from './eam-downtime-timer.component';
import { EamItemSelectComponent, EamLookupSelectComponent } from './eam-selects.component';
import { EamTPipe } from './eam-translation.service';
import { EamItemLookup, EamWorkOrder } from './eam.models';
import { EamWorkOrderDetailStore } from './eam.stores';
import {
  allStepsDone,
  canAssign,
  canCancel,
  canComplete,
  canConsumeParts,
  canMarkPendingParts,
  canSignLoto,
  canStart,
  canVerifyClose,
  ConsumeDraft,
  consumePayload,
  isMachineStopped,
  isTerminal,
  lotoSignPayload,
  priorityColor,
  shortHash,
  startBlockedByLoto,
  toggleStep,
  workOrderStatusColor,
} from './eam.util';

/** Work order detail: state machine actions, the LOTO sign-off that gates the start, spare parts consumption, completion, verify-close and cancel. */
@Component({
  selector: 'app-eam-work-order-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EamCompletionModalComponent,
    EamDowntimeTimerComponent,
    EamEnumPipe,
    EamItemSelectComponent,
    EamLookupSelectComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [EamWorkOrderDetailStore],
  styleUrl: './eam.scss',
  template: `
    <nz-drawer
      nzWidth="760"
      [nzVisible]="visible()"
      [nzTitle]="titleTpl"
      (nzOnClose)="visible.set(false)"
    >
      <ng-template #titleTpl>
        {{ 'EAM.UI.work_order' | eamT }}
        @if (store.order(); as current) {
          <span data-test="wo-number">{{ current.work_order_number }}</span>
        }
      </ng-template>
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="store.loading() || store.busy()">
          @if (store.error(); as problem) {
            <nz-alert
              class="feedback"
              data-test="wo-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="problem.detail ?? ('EAM.UI.save_error' | eamT)"
              [nzDescription]="problem.code"
            ></nz-alert>
          }
          @if (store.order(); as order) {
            <div class="detail-head">
              <div>
                <nz-tag [nzColor]="statusTone(order)" data-test="wo-status">{{
                  order.status | eamEnum: 'workOrderStatus'
                }}</nz-tag>
                <nz-tag [nzColor]="priorityTone(order)">{{
                  order.priority | eamEnum: 'priority'
                }}</nz-tag>
                <nz-tag>{{ order.maintenance_type | eamEnum: 'maintenanceType' }}</nz-tag>
                @if (order.requires_loto) {
                  <nz-tag nzColor="purple">LOTO</nz-tag>
                }
              </div>
              @if (stopped(order)) {
                <div data-test="wo-downtime">
                  <span class="hint">{{ 'EAM.UI.downtime_running' | eamT }}</span>
                  <strong class="downtime-big">
                    <app-eam-downtime-timer
                      [stoppedAt]="order.machine_stopped_at"
                      [restartedAt]="order.machine_restarted_at"
                      [finalMinutes]="order.actual_downtime_minutes"
                    />
                  </strong>
                </div>
              }
            </div>

            <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" data-test="wo-details">
              <nz-descriptions-item [nzTitle]="'EAM.UI.col_asset' | eamT" [nzSpan]="2">{{
                order.asset ? order.asset.asset_code + ' — ' + order.asset.name : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.failure_description' | eamT" [nzSpan]="2">{{
                order.failure_description ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.plan' | eamT">{{
                order.plan_title ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.reported_via' | eamT">{{
                order.reported_via ? ('EAM.UI.via_' + order.reported_via | eamT) : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.failure_code' | eamT">{{
                order.failure_code_iso14224 ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.assigned_technician' | eamT">{{
                order.assigned_technician_name ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.external_vendor' | eamT">{{
                order.external_vendor_name ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.scheduled_for' | eamT">{{
                order.scheduled_for ? (order.scheduled_for | date: 'medium') : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.started_at' | eamT">{{
                order.started_at ? (order.started_at | date: 'medium') : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.completed_at' | eamT">{{
                order.completed_at ? (order.completed_at | date: 'medium') : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.col_downtime' | eamT">{{
                order.actual_downtime_minutes !== null
                  ? (order.actual_downtime_minutes | number: '1.0-0') + ' min'
                  : '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.root_cause' | eamT" [nzSpan]="2">{{
                order.root_cause_analysis ?? '—'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'EAM.UI.resolution_notes' | eamT" [nzSpan]="2">{{
                order.resolution_notes ?? '—'
              }}</nz-descriptions-item>
            </nz-descriptions>

            @if (order.plan_tasks.length > 0) {
              <h3 class="section-title">
                {{ 'EAM.UI.execution_checklist' | eamT }}
                <nz-tag data-test="wo-tasks-progress"
                  >{{ tasksDone().length }} / {{ order.plan_tasks.length }}</nz-tag
                >
              </h3>
              <div class="loto-steps" data-test="wo-tasks">
                @for (task of order.plan_tasks; track task.step) {
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label
                    nz-checkbox
                    [attr.data-test]="'wo-task-' + task.step"
                    [nzDisabled]="finished(order)"
                    [ngModel]="tasksDone().includes(task.step)"
                    (ngModelChange)="setTaskDone(task.step, $event)"
                  >
                    {{ task.step }}. {{ task.description }}
                    @if (task.mandatory) {
                      <nz-tag nzColor="red">{{ 'EAM.UI.mandatory' | eamT }}</nz-tag>
                    }
                  </label>
                }
              </div>
            }

            @if (canAssignOrder(order)) {
              <h3 class="section-title">{{ 'EAM.UI.assign' | eamT }}</h3>
              <div class="toolbar" data-test="wo-assign">
                <div class="field">
                  <span>{{ 'EAM.UI.assigned_technician' | eamT }}</span>
                  <app-eam-lookup-select
                    source="users"
                    testId="wo-assign-technician"
                    [value]="assignTechnician()"
                    (valueChange)="assignTechnician.set($event)"
                  />
                </div>
                <div class="field">
                  <span>{{ 'EAM.UI.external_vendor' | eamT }}</span>
                  <app-eam-lookup-select
                    source="suppliers"
                    testId="wo-assign-vendor"
                    [value]="assignVendor()"
                    (valueChange)="assignVendor.set($event)"
                  />
                </div>
                <button
                  nz-button
                  type="button"
                  data-test="wo-assign-submit"
                  [disabled]="assignTechnician() === null && assignVendor() === null"
                  (click)="assign(order)"
                >
                  {{ 'EAM.UI.assign' | eamT }}
                </button>
              </div>
            }

            @if (order.requires_loto) {
              <section
                class="loto-panel"
                data-test="wo-loto"
                [class.signed]="order.safety_permit_signed"
              >
                <h3>
                  {{ 'EAM.UI.loto_signoff' | eamT }}
                  @if (order.loto_template_code) {
                    <nz-tag data-test="loto-template-code">{{ order.loto_template_code }}</nz-tag>
                  }
                </h3>
                @if (order.safety_permit_signed) {
                  <nz-tag nzColor="green" data-test="loto-signed">{{
                    'EAM.UI.loto_signed' | eamT
                  }}</nz-tag>
                  @if (order.loto_checklist_completed; as signoff) {
                    <p>
                      {{
                        'EAM.UI.loto_signed_by'
                          | eamT
                            : {
                                name: signoff.signed_by,
                                date: (signoff.signed_at | date: 'medium'),
                              }
                      }}
                    </p>
                    @if (signoff.padlock_reference) {
                      <p>
                        {{ 'EAM.UI.padlock_reference' | eamT }}: {{ signoff.padlock_reference }}
                      </p>
                    }
                    @for (photo of signoff.photo_references; track photo) {
                      <nz-tag>{{ photo }}</nz-tag>
                    }
                  }
                } @else {
                  <nz-alert
                    nzType="warning"
                    nzShowIcon
                    data-test="loto-required"
                    [nzMessage]="'EAM.UI.loto_required_hint' | eamT"
                  ></nz-alert>
                  @if (canSignOrder(order)) {
                    <div class="loto-steps" data-test="loto-steps">
                      @for (step of order.loto_steps; track step.step) {
                        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                        <label
                          nz-checkbox
                          [attr.data-test]="'loto-step-' + step.step"
                          [ngModel]="lotoDone().includes(step.step)"
                          (ngModelChange)="setStep(step.step, $event)"
                        >
                          {{ step.step }}. {{ step.text }}
                        </label>
                      }
                    </div>
                    <div class="form-grid">
                      <label class="field">
                        <span>{{ 'EAM.UI.padlock_reference' | eamT }}</span>
                        <input
                          nz-input
                          data-test="loto-padlock"
                          [ngModel]="padlock()"
                          (ngModelChange)="padlock.set($event)"
                        />
                      </label>
                      <label class="field">
                        <span>{{ 'EAM.UI.photo_references' | eamT }}</span>
                        <div class="inline-actions">
                          <input
                            nz-input
                            data-test="loto-photo-input"
                            [placeholder]="'EAM.UI.photo_reference_placeholder' | eamT"
                            [ngModel]="photoInput()"
                            (ngModelChange)="photoInput.set($event)"
                            (keydown.enter)="addPhoto($event)"
                          />
                          <button
                            nz-button
                            type="button"
                            data-test="loto-photo-add"
                            (click)="addPhoto()"
                          >
                            {{ 'EAM.UI.add' | eamT }}
                          </button>
                        </div>
                      </label>
                      <div class="field wide">
                        @for (photo of photos(); track photo; let index = $index) {
                          <nz-tag nzMode="closeable" (nzOnClose)="removePhoto(index)">{{
                            photo
                          }}</nz-tag>
                        }
                      </div>
                      <label class="field wide">
                        <span>{{ 'EAM.UI.loto_signature' | eamT }}</span>
                        <input
                          nz-input
                          data-test="loto-signature"
                          [placeholder]="'EAM.UI.signature_placeholder' | eamT"
                          [ngModel]="signature()"
                          (ngModelChange)="signature.set($event)"
                        />
                      </label>
                    </div>
                    <button
                      nz-button
                      nzType="primary"
                      type="button"
                      data-test="loto-sign"
                      [disabled]="!lotoReady(order)"
                      (click)="signLoto(order)"
                    >
                      {{ 'EAM.UI.loto_sign' | eamT }}
                    </button>
                  }
                }
              </section>
            }

            <div class="row-actions" data-test="wo-actions">
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="wo-start"
                [disabled]="!startEnabled(order)"
                (click)="act('start', order)"
              >
                {{ 'EAM.UI.action_start' | eamT }}
              </button>
              <button
                nz-button
                type="button"
                data-test="wo-pending-parts"
                [disabled]="!pendingEnabled(order)"
                (click)="act('pendingParts', order)"
              >
                {{ 'EAM.UI.action_pending_parts' | eamT }}
              </button>
              <button
                nz-button
                nzType="primary"
                type="button"
                data-test="wo-complete"
                [disabled]="!completeEnabled(order)"
                (click)="completeVisible.set(true)"
              >
                {{ 'EAM.UI.action_complete' | eamT }}
              </button>
              <button
                nz-button
                type="button"
                data-test="wo-verify-close"
                [disabled]="!verifyEnabled(order)"
                (click)="act('verifyClose', order)"
              >
                {{ 'EAM.UI.action_verify_close' | eamT }}
              </button>
              <button
                nz-button
                nzDanger
                type="button"
                data-test="wo-cancel"
                [disabled]="!cancelEnabled(order)"
                (click)="cancelOpen.set(!cancelOpen())"
              >
                {{ 'EAM.UI.action_cancel' | eamT }}
              </button>
            </div>
            @if (startBlocked(order)) {
              <p class="error-text" data-test="wo-start-blocked">
                {{ 'EAM.UI.start_blocked_loto' | eamT }}
              </p>
            }
            @if (cancelOpen()) {
              <div class="toolbar" data-test="wo-cancel-panel">
                <label class="field grow">
                  <span>{{ 'EAM.UI.cancel_reason' | eamT }}</span>
                  <input
                    nz-input
                    data-test="wo-cancel-reason"
                    [ngModel]="cancelReason()"
                    (ngModelChange)="cancelReason.set($event)"
                  />
                </label>
                <button
                  nz-button
                  nzDanger
                  type="button"
                  data-test="wo-cancel-confirm"
                  (click)="cancel(order)"
                >
                  {{ 'EAM.UI.cancel_confirm' | eamT }}
                </button>
              </div>
            }

            <h3 class="section-title">{{ 'EAM.UI.spare_parts' | eamT }}</h3>
            <nz-table
              nzSize="small"
              data-test="wo-parts"
              [nzData]="order.spare_parts"
              [nzShowPagination]="false"
              [nzNoResult]="'EAM.UI.empty' | eamT"
            >
              <thead>
                <tr>
                  <th>{{ 'EAM.UI.col_item' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.reserved_qty' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.consumed_qty' | eamT }}</th>
                  <th class="num">{{ 'EAM.UI.unit_cost' | eamT }}</th>
                </tr>
              </thead>
              <tbody>
                @for (part of order.spare_parts; track part.id) {
                  <tr>
                    <td>{{ part.sku ? part.sku + ' — ' : '' }}{{ part.name }}</td>
                    <td class="num">{{ part.reserved_qty | number: '1.0-2' }}</td>
                    <td class="num">{{ part.consumed_qty | number: '1.0-2' }}</td>
                    <td class="num">
                      {{ part.unit_cost !== null ? (part.unit_cost | number: '1.2-2') : '—' }}
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>

            @if (consumeAllowed(order)) {
              <h4>{{ 'EAM.UI.consume_parts' | eamT }}</h4>
              <div data-test="wo-consume">
                @for (row of consumeRows(); track $index; let index = $index) {
                  <div class="kit-row consume-row">
                    <app-eam-item-select
                      [testId]="'consume-item-' + index"
                      [value]="row.warehouse_item_id"
                      (picked)="pickConsumeItem(index, $event)"
                    />
                    <nz-input-number
                      [attr.aria-label]="'EAM.UI.consumed_qty' | eamT"
                      [nzMin]="0"
                      [ngModel]="row.consumed_qty"
                      (ngModelChange)="setConsume(index, { consumed_qty: $event })"
                    />
                    <button nz-button nzDanger type="button" (click)="removeConsume(index)">
                      {{ 'EAM.UI.remove' | eamT }}
                    </button>
                  </div>
                }
                <div class="row-actions">
                  <button nz-button type="button" data-test="consume-add" (click)="addConsume()">
                    {{ 'EAM.UI.add_kit_item' | eamT }}
                  </button>
                  <button
                    nz-button
                    type="button"
                    data-test="consume-submit"
                    [disabled]="consumePayloadOf().parts.length === 0"
                    (click)="consume(order)"
                  >
                    {{ 'EAM.UI.consume_submit' | eamT }}
                  </button>
                </div>
              </div>
            }

            <div class="totals" data-test="wo-costs">
              <span
                >{{ 'EAM.UI.cost_parts' | eamT }}:
                {{ order.spare_parts_total_cost ?? 0 | number: '1.2-2' }}</span
              >
              <span
                >{{ 'EAM.UI.cost_labor' | eamT }}:
                {{ order.internal_labor_cost ?? 0 | number: '1.2-2' }}</span
              >
              <span
                >{{ 'EAM.UI.cost_vendor' | eamT }}:
                {{ order.external_vendor_cost ?? 0 | number: '1.2-2' }}</span
              >
              <strong
                >{{ 'EAM.UI.cost_total' | eamT }}:
                {{ order.total_cost ?? 0 | number: '1.2-2' }}</strong
              >
            </div>

            @if (order.operator_signature_hash || order.technician_signature_hash) {
              <h4>{{ 'EAM.UI.signatures' | eamT }}</h4>
              <p class="signature-hash">
                {{ 'EAM.UI.operator_signature' | eamT }}: {{ short(order.operator_signature_hash)
                }}<br />
                {{ 'EAM.UI.technician_signature' | eamT }}:
                {{ short(order.technician_signature_hash) }}
              </p>
            }

            <app-eam-completion-modal
              [(visible)]="completeVisible"
              [order]="order"
              (completed)="onChanged($event)"
            />
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
})
export class EamWorkOrderDrawerComponent {
  protected readonly store = inject(EamWorkOrderDetailStore);
  private readonly events = inject(EamEventsService);

  readonly visible = model(false);
  readonly orderId = input<string | null>(null);
  /** The work order after every successful action, so the list can refresh its row. */
  readonly changed = output<EamWorkOrder>();

  protected readonly completeVisible = signal(false);
  protected readonly cancelOpen = signal(false);
  protected readonly cancelReason = signal('');
  protected readonly assignTechnician = signal<string | null>(null);
  protected readonly assignVendor = signal<string | null>(null);
  protected readonly lotoDone = signal<number[]>([]);
  protected readonly padlock = signal('');
  protected readonly photos = signal<string[]>([]);
  protected readonly photoInput = signal('');
  protected readonly signature = signal('');
  protected readonly consumeRows = signal<ConsumeDraft[]>([]);
  /** The steps of the execution checklist the technician ticked (a working aid of the screen: the API keeps no per step result). */
  protected readonly tasksDone = signal<number[]>([]);

  protected readonly consumePayloadOf = computed(() => consumePayload(this.consumeRows()));

  constructor() {
    effect(() => {
      const id = this.orderId();
      if (this.visible() && id !== null) {
        untracked(() => {
          this.resetForms();
          void this.store.load(id);
        });
      }
    });
  }

  // --- State machine gates (the API enforces the same rules; the buttons only follow them) ---

  protected statusTone(order: EamWorkOrder): string {
    return workOrderStatusColor(order.status);
  }

  protected priorityTone(order: EamWorkOrder): string {
    return priorityColor(order.priority);
  }

  protected stopped(order: EamWorkOrder): boolean {
    return (
      order.machine_stopped_at !== null &&
      (isMachineStopped(order) || order.actual_downtime_minutes !== null)
    );
  }

  protected canAssignOrder = canAssign;
  protected canSignOrder = canSignLoto;
  protected short = shortHash;

  protected startEnabled(order: EamWorkOrder): boolean {
    return canStart(order);
  }

  /** The start of an order that needs the lockout permit stays blocked until it is signed. */
  protected startBlocked(order: EamWorkOrder): boolean {
    return (
      ['Open', 'Assigned', 'LotoLocked', 'PendingParts'].includes(order.status) &&
      startBlockedByLoto(order)
    );
  }

  protected pendingEnabled(order: EamWorkOrder): boolean {
    return canMarkPendingParts(order);
  }

  protected completeEnabled(order: EamWorkOrder): boolean {
    return canComplete(order);
  }

  protected verifyEnabled(order: EamWorkOrder): boolean {
    return canVerifyClose(order);
  }

  protected cancelEnabled(order: EamWorkOrder): boolean {
    return canCancel(order);
  }

  protected consumeAllowed(order: EamWorkOrder): boolean {
    return canConsumeParts(order);
  }

  protected lotoReady(order: EamWorkOrder): boolean {
    return allStepsDone(order.loto_steps, this.lotoDone()) && this.signature().trim() !== '';
  }

  // --- LOTO sign-off ---

  protected setStep(step: number, checked: boolean): void {
    this.lotoDone.update((done) => toggleStep(done, step, checked));
  }

  protected setTaskDone(step: number, checked: boolean): void {
    this.tasksDone.update((done) => toggleStep(done, step, checked));
  }

  protected finished(order: EamWorkOrder): boolean {
    return isTerminal(order.status);
  }

  protected addPhoto(event?: Event): void {
    event?.preventDefault();
    const reference = this.photoInput().trim();
    if (reference !== '' && !this.photos().includes(reference)) {
      this.photos.update((list) => [...list, reference]);
    }
    this.photoInput.set('');
  }

  protected removePhoto(index: number): void {
    this.photos.update((list) => list.filter((_photo, position) => position !== index));
  }

  protected async signLoto(order: EamWorkOrder): Promise<void> {
    if (!this.lotoReady(order)) {
      return;
    }
    const outcome = await this.store.signLoto(
      order.id,
      lotoSignPayload(this.lotoDone(), this.padlock(), this.photos(), this.signature()),
    );
    this.afterAction(outcome.value);
  }

  // --- Actions ---

  protected async assign(order: EamWorkOrder): Promise<void> {
    const outcome = await this.store.assign(order.id, {
      assigned_technician_id: this.assignTechnician(),
      external_vendor_id: this.assignVendor(),
    });
    this.afterAction(outcome.value);
  }

  protected async act(
    action: 'start' | 'pendingParts' | 'verifyClose',
    order: EamWorkOrder,
  ): Promise<void> {
    const outcome = await this.store[action](order.id);
    this.afterAction(outcome.value);
  }

  protected async cancel(order: EamWorkOrder): Promise<void> {
    const reason = this.cancelReason().trim();
    const outcome = await this.store.cancel(order.id, reason === '' ? undefined : reason);
    if (outcome.ok) {
      this.cancelOpen.set(false);
      this.cancelReason.set('');
    }
    this.afterAction(outcome.value);
  }

  protected addConsume(): void {
    this.consumeRows.update((rows) => [
      ...rows,
      { warehouse_item_id: null, warehouse_id: null, consumed_qty: 1, unit_cost: null },
    ]);
  }

  protected setConsume(index: number, patch: Partial<ConsumeDraft>): void {
    this.consumeRows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  protected pickConsumeItem(index: number, item: EamItemLookup | null): void {
    this.setConsume(index, {
      warehouse_item_id: item?.id ?? null,
      unit_cost: item?.unit_cost ?? null,
    });
  }

  protected removeConsume(index: number): void {
    this.consumeRows.update((rows) => rows.filter((_row, position) => position !== index));
  }

  protected async consume(order: EamWorkOrder): Promise<void> {
    const payload = this.consumePayloadOf();
    if (payload.parts.length === 0) {
      return;
    }
    const outcome = await this.store.consumeParts(order.id, payload);
    if (outcome.ok) {
      this.consumeRows.set([]);
    }
    this.afterAction(outcome.value);
  }

  protected onChanged(order: EamWorkOrder): void {
    this.afterAction(order);
  }

  private afterAction(order: EamWorkOrder | null): void {
    if (order !== null) {
      this.changed.emit(order);
      this.events.notify();
    }
  }

  private resetForms(): void {
    this.completeVisible.set(false);
    this.cancelOpen.set(false);
    this.cancelReason.set('');
    this.assignTechnician.set(null);
    this.assignVendor.set(null);
    this.lotoDone.set([]);
    this.padlock.set('');
    this.photos.set([]);
    this.photoInput.set('');
    this.signature.set('');
    this.consumeRows.set([]);
    this.tasksDone.set([]);
    this.store.clear();
  }
}
