import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { RTI_CYCLE_TYPES, RTI_UNIT_STATUSES, RtiCycle, RtiCycleType, RtiUnit } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RtiTypeSelectComponent } from './rti-selects.component';
import { RtiSanitationStore } from './rti.stores';
import { activeFilters, isoDate, RtiProblem, unitStatusColor } from './rti.util';

const QUEUE_STATUSES = RTI_UNIT_STATUSES.filter((status) =>
  [
    'returned_pending_sanitation',
    'in_sanitation',
    'quarantined_incompatible',
    'inspection_expired',
  ].includes(status),
);

/** Sanitation and ADR periodic inspection queue: units waiting for a wash or a test, with the cycle dialogs (type, certificate, pass / fail). */
@Component({
  selector: 'app-rti-sanitation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RtiTypeSelectComponent,
    TranslatePipe,
  ],
  providers: [RtiSanitationStore],
  styleUrl: './rti.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.RTI_SANITATION' | translate"
      [subtitle]="'RTI.UI.sanitation_hint' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        [nzType]="message.type"
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('RTI.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar" data-test="filters">
      <label class="field">
        <span>{{ 'RTI.UI.col_status' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="queue-status"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); apply()"
        >
          @for (value of queueStatuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'RTI.V.UNIT_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <div class="field">
        <span>{{ 'RTI.UI.col_type' | translate }}</span>
        <app-rti-type-select
          testId="queue-type"
          [value]="typeId()"
          (valueChange)="typeId.set($event); apply()"
        />
      </div>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="queue-table"
        nzFrontPagination="false"
        [nzData]="store.queue()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'RTI.UI.col_serial' | translate }}</th>
            <th>{{ 'RTI.UI.col_type' | translate }}</th>
            <th>{{ 'RTI.UI.col_status' | translate }}</th>
            <th>{{ 'RTI.UI.last_load' | translate }}</th>
            <th>{{ 'RTI.UI.col_adr_expiry' | translate }}</th>
            <th>{{ 'RTI.UI.col_last_sanitized' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (unit of store.queue(); track unit.id) {
            <tr [attr.data-test]="'queue-row-' + unit.serial_number">
              <td>{{ unit.serial_number }}</td>
              <td>{{ unit.type?.code }}</td>
              <td>
                <nz-tag [nzColor]="color(unit)">{{
                  'RTI.V.UNIT_STATUS.' + unit.status | translate
                }}</nz-tag>
              </td>
              <td>
                {{ unit.last_contained_hazard_class ?? '—' }}
                @if (unit.allergen_flags?.length) {
                  <span class="hint"> {{ unit.allergen_flags?.join(', ') }}</span>
                }
              </td>
              <td [class.overdue]="unit.inspection_expired">
                {{ unit.next_inspection_due_at ?? '—' }}
              </td>
              <td>{{ unit.last_sanitized_at ? unit.last_sanitized_at.slice(0, 10) : '—' }}</td>
              <td class="row-actions">
                @if (unit.status !== 'in_sanitation') {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'open-' + unit.serial_number"
                    (click)="openCycle(unit)"
                  >
                    {{ 'RTI.UI.open_cycle' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  type="button"
                  [attr.data-test]="'complete-' + unit.serial_number"
                  (click)="prepareComplete(unit)"
                >
                  {{ 'RTI.UI.complete_cycle' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="opening() !== null"
      [nzTitle]="'RTI.UI.open_cycle' | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkLoading]="busy()"
      (nzOnOk)="saveOpen()"
      (nzOnCancel)="opening.set(null)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        <div class="form-grid" data-test="open-form">
          <label class="field wide">
            <span>{{ 'RTI.UI.cycle_type' | translate }}</span>
            <nz-select
              data-test="cycle-type"
              [ngModel]="cycleType()"
              (ngModelChange)="cycleType.set($event)"
            >
              @for (value of cycleTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'RTI.V.CYCLE_TYPE.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.performed_by' | translate }}</span>
            <input
              nz-input
              data-test="performed-by"
              [ngModel]="performedBy()"
              (ngModelChange)="performedBy.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.previous_residue' | translate }}</span>
            <input nz-input [ngModel]="residue()" (ngModelChange)="residue.set($event)" />
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            class="field wide"
            nz-checkbox
            [ngModel]="startNow()"
            (ngModelChange)="startNow.set($event)"
            >{{ 'RTI.UI.start_now' | translate }}</label
          >
          <label class="field wide">
            <span>{{ 'RTI.UI.notes' | translate }}</span>
            <input nz-input [ngModel]="notes()" (ngModelChange)="notes.set($event)" />
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="completing() !== null"
      [nzTitle]="'RTI.UI.complete_cycle' | translate"
      [nzOkText]="'RTI.UI.save' | translate"
      [nzCancelText]="'RTI.UI.cancel' | translate"
      [nzOkDisabled]="!completeValid()"
      [nzOkLoading]="busy()"
      (nzOnOk)="saveComplete()"
      (nzOnCancel)="completing.set(null)"
    >
      <ng-container *nzModalContent>
        @if (modalProblem(); as problem) {
          <nz-alert
            class="feedback"
            data-test="modal-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="problem.detail ?? ('RTI.UI.save_error' | translate)"
          ></nz-alert>
        }
        @if (completing(); as cycle) {
          <p>
            <strong>{{ 'RTI.V.CYCLE_TYPE.' + cycle.cycle_type | translate }}</strong>
            <nz-tag>{{ 'RTI.V.CYCLE_STATUS.' + cycle.status | translate }}</nz-tag>
            @if (cycle.status === 'scheduled') {
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="cycle-start"
                (click)="startCycle(cycle)"
              >
                {{ 'RTI.UI.start_cycle' | translate }}
              </button>
            }
          </p>
        }
        <div class="form-grid" data-test="complete-form">
          <div class="field wide">
            <nz-radio-group
              data-test="outcome"
              [ngModel]="outcome()"
              (ngModelChange)="outcome.set($event)"
            >
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button nzValue="passed" data-test="outcome-passed">{{
                'RTI.V.CYCLE_STATUS.passed' | translate
              }}</label>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-radio-button nzValue="failed_quarantined" data-test="outcome-failed">{{
                'RTI.V.CYCLE_STATUS.failed_quarantined' | translate
              }}</label>
            </nz-radio-group>
          </div>
          <label class="field">
            <span>{{ 'RTI.UI.certificate' | translate }}</span>
            <input
              nz-input
              data-test="certificate"
              [ngModel]="certificate()"
              (ngModelChange)="certificate.set($event)"
            />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.performed_by' | translate }}</span>
            <input nz-input [ngModel]="performedBy()" (ngModelChange)="performedBy.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.completed_at' | translate }}</span>
            <nz-date-picker
              [ngModel]="completedAt()"
              (ngModelChange)="completedAt.set($event)"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'RTI.UI.next_inspection' | translate }}</span>
            <nz-date-picker
              [ngModel]="nextValid()"
              (ngModelChange)="nextValid.set($event)"
            ></nz-date-picker>
          </label>
          <label class="field wide">
            <span>{{ 'RTI.UI.notes' | translate }}</span>
            <input nz-input [ngModel]="notes()" (ngModelChange)="notes.set($event)" />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class RtiSanitationComponent implements OnInit {
  protected readonly store = inject(RtiSanitationStore);

  protected readonly queueStatuses = QUEUE_STATUSES;
  protected readonly cycleTypes = RTI_CYCLE_TYPES;

  protected readonly status = signal<string | null>(null);
  protected readonly typeId = signal<string | null>(null);
  protected readonly feedback = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly modalProblem = signal<RtiProblem | null>(null);
  protected readonly busy = signal(false);

  protected readonly opening = signal<RtiUnit | null>(null);
  protected readonly completing = signal<RtiCycle | null>(null);
  protected readonly cycleType = signal<RtiCycleType>('standard_wash');
  protected readonly performedBy = signal('');
  protected readonly residue = signal('');
  protected readonly startNow = signal(true);
  protected readonly notes = signal('');
  protected readonly outcome = signal<'passed' | 'failed_quarantined'>('passed');
  protected readonly certificate = signal('');
  protected readonly completedAt = signal<Date | null>(null);
  protected readonly nextValid = signal<Date | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected color(unit: RtiUnit): ReturnType<typeof unitStatusColor> {
    return unitStatusColor(unit.status);
  }

  protected apply(): void {
    void this.store.load(
      activeFilters({
        status: this.status() ?? undefined,
        rti_container_type_id: this.typeId() ?? undefined,
      }),
    );
  }

  protected page(index: number): void {
    void this.store.load({ ...this.store.filters(), page: index });
  }

  private resetForm(): void {
    this.modalProblem.set(null);
    this.performedBy.set('');
    this.residue.set('');
    this.notes.set('');
    this.certificate.set('');
    this.completedAt.set(null);
    this.nextValid.set(null);
    this.outcome.set('passed');
  }

  protected openCycle(unit: RtiUnit): void {
    this.resetForm();
    this.cycleType.set(
      unit.type?.requires_periodic_inspection && unit.inspection_expired
        ? 'adr_periodic_inspection_2_5y'
        : 'standard_wash',
    );
    this.opening.set(unit);
  }

  protected async saveOpen(): Promise<void> {
    const unit = this.opening();
    if (unit === null) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.store.openCycle({
      rti_serialized_unit_id: unit.id,
      cycle_type: this.cycleType(),
      start: this.startNow(),
      previous_hazard_or_allergen: this.residue() === '' ? null : this.residue(),
      performed_by: this.performedBy() === '' ? null : this.performedBy(),
      notes: this.notes() === '' ? null : this.notes(),
    });
    this.busy.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.opening.set(null);
      this.feedback.set({ type: 'success', key: 'RTI.UI.saved', text: null });
    }
  }

  /** The cycle to close is the open one of the unit: the API lists the cycles of a unit by status. */
  protected async prepareComplete(unit: RtiUnit): Promise<void> {
    const outcome = await this.store.cycles(unit.id);
    const open =
      outcome.value?.find(
        (cycle) => cycle.status === 'in_progress' || cycle.status === 'scheduled',
      ) ?? null;
    if (open === null) {
      this.feedback.set({
        type: 'error',
        key: 'RTI.UI.no_open_cycle',
        text: outcome.problem?.detail ?? null,
      });
      return;
    }
    this.resetForm();
    this.completing.set(open);
  }

  protected completeValid(): boolean {
    const cycle = this.completing();
    const needsCertificate =
      cycle?.cycle_type.startsWith('adr_periodic') && this.outcome() === 'passed';
    return cycle !== null && (!needsCertificate || this.certificate().trim() !== '');
  }

  protected async startCycle(cycle: RtiCycle): Promise<void> {
    const outcome = await this.store.startCycle(cycle.id);
    if (outcome.value) {
      this.completing.set(outcome.value);
    }
    this.modalProblem.set(outcome.problem);
  }

  protected async saveComplete(): Promise<void> {
    const cycle = this.completing();
    if (cycle === null || !this.completeValid()) {
      return;
    }
    this.busy.set(true);
    const outcome = await this.store.completeCycle(cycle.id, {
      outcome: this.outcome(),
      certificate_number: this.certificate() === '' ? null : this.certificate(),
      performed_by: this.performedBy() === '' ? null : this.performedBy(),
      completed_at: this.completedAt() ? isoDate(this.completedAt() as Date) : null,
      next_inspection_valid_until: this.nextValid() ? isoDate(this.nextValid() as Date) : null,
      notes: this.notes() === '' ? null : this.notes(),
    });
    this.busy.set(false);
    this.modalProblem.set(outcome.problem);
    if (outcome.ok) {
      this.completing.set(null);
      this.feedback.set({ type: 'success', key: 'RTI.UI.saved', text: null });
    }
  }
}
