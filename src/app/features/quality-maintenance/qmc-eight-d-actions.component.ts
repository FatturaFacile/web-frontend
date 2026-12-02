import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_ACTION_TYPES,
  QmcActionType,
  QmcEightD,
  QmcEightDAction,
  QmcEightDActionPayload,
} from '@core';
import { TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QmcEightDStore } from './qmc.stores';
import { colorOf, isEightDActive, qmcLabel, textOrNull, uuidOrNull } from './qmc.util';

const ACTION_STATUS_COLORS: Record<string, string> = {
  open: 'blue',
  in_progress: 'processing',
  done: 'green',
  cancelled: 'default',
};

/** Corrective action tracker of a discipline: add an action with assignee and target date, complete it with evidence, cancel it. */
@Component({
  selector: 'app-qmc-eight-d-actions',
  imports: [
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <h4 class="section-title">{{ 'QMC.UI.eightD.actions.title' | translate }}</h4>
    <nz-table [nzData]="actions()" nzSize="small" [nzShowPagination]="false" data-test="actions">
      <thead>
        <tr>
          <th>{{ 'QMC.UI.eightD.actions.action' | translate }}</th>
          <th>{{ 'QMC.UI.eightD.actions.type' | translate }}</th>
          <th>{{ 'QMC.UI.eightD.actions.assignee' | translate }}</th>
          <th>{{ 'QMC.UI.common.targetDate' | translate }}</th>
          <th>{{ 'QMC.UI.common.status' | translate }}</th>
          <th>{{ 'QMC.UI.eightD.actions.evidence' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (action of actions(); track action.id) {
          <tr>
            <td>{{ action.title }}</td>
            <td>{{ label('ACTION_TYPE', action.type) | translate }}</td>
            <td>{{ action.assignee_id ?? '-' }}</td>
            <td>
              {{ action.target_date ?? '-' }}
              @if (action.is_overdue) {
                <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
              }
            </td>
            <td>
              <nz-tag [nzColor]="statusColor(action.status)">{{
                label('ACTION_STATUS', action.status) | translate
              }}</nz-tag>
            </td>
            <td>{{ action.evidence_notes ?? '-' }}</td>
            <td>
              @if (editable() && (action.status === 'open' || action.status === 'in_progress')) {
                <div class="row-actions">
                  @if (completing() !== action.id) {
                    <button
                      nz-button
                      nzType="link"
                      data-test="complete-action"
                      (click)="startCompleting(action)"
                    >
                      {{ 'QMC.UI.eightD.actions.complete' | translate }}
                    </button>
                  }
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'QMC.UI.eightD.actions.cancelConfirm' | translate"
                    (nzOnConfirm)="cancelAction(action)"
                  >
                    {{ 'QMC.UI.common.cancel' | translate }}
                  </button>
                </div>
              }
            </td>
          </tr>
          @if (completing() === action.id) {
            <tr>
              <td colspan="7">
                <form
                  class="inline-row"
                  [formGroup]="completeForm"
                  (ngSubmit)="complete(action)"
                  data-test="complete-form"
                >
                  <label class="field">
                    <span>{{ 'QMC.UI.eightD.actions.evidenceNotes' | translate }}</span>
                    <input nz-input formControlName="evidence_notes" maxlength="5000" />
                  </label>
                  <label class="field">
                    <span>{{ 'QMC.UI.eightD.actions.evidenceDocument' | translate }}</span>
                    <input nz-input formControlName="evidence_document_id" maxlength="36" />
                  </label>
                  <button
                    nz-button
                    nzType="primary"
                    type="submit"
                    [disabled]="completeForm.invalid || store.saving()"
                  >
                    {{ 'QMC.UI.eightD.actions.complete' | translate }}
                  </button>
                  <button nz-button type="button" (click)="completing.set(null)">
                    {{ 'QMC.UI.common.cancel' | translate }}
                  </button>
                </form>
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>
    @if (actions().length === 0) {
      <p class="hint" data-test="no-actions">{{ 'QMC.UI.eightD.actions.empty' | translate }}</p>
    }

    @if (editable()) {
      <form class="panel stack" [formGroup]="form" (ngSubmit)="add()" data-test="action-form">
        <div class="form-grid">
          <label class="field wide">
            <span>{{ 'QMC.UI.eightD.actions.action' | translate }} *</span>
            <input nz-input formControlName="title" maxlength="250" data-test="action-title" />
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.eightD.actions.type' | translate }}</span>
            <nz-select formControlName="type">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="label('ACTION_TYPE', type) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.eightD.actions.assignee' | translate }}</span>
            <input nz-input formControlName="assignee_id" maxlength="36" />
            @if (form.controls.assignee_id.invalid) {
              <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
            }
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.common.targetDate' | translate }}</span>
            <input nz-input type="date" formControlName="target_date" />
          </label>
          <label class="field wide">
            <span>{{ 'QMC.UI.common.description' | translate }}</span>
            <textarea nz-input rows="2" formControlName="description" maxlength="5000"></textarea>
          </label>
        </div>
        @if (error() !== null) {
          <nz-alert
            data-test="action-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error() || ('QMC.UI.common.error' | translate)"
          ></nz-alert>
        }
        <div class="inline-row">
          <button
            nz-button
            type="submit"
            data-test="add-action"
            [disabled]="form.invalid || store.saving()"
          >
            {{ 'QMC.UI.eightD.actions.add' | translate }}
          </button>
        </div>
      </form>
    }
  `,
})
export class QmcEightDActionsComponent {
  readonly store = inject(QmcEightDStore);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly report = input.required<QmcEightD>();
  readonly discipline = input.required<number>();
  /** Type the form starts with for this discipline (containment for D3, corrective for D5 and D6, preventive for D7). */
  readonly defaultType = input<QmcActionType>('corrective');

  readonly types = QMC_ACTION_TYPES;
  readonly label = qmcLabel;
  readonly completing = signal<string | null>(null);
  readonly error = signal<string | null>(null);

  readonly actions = computed<QmcEightDAction[]>(() =>
    (this.report().actions ?? []).filter((action) => action.discipline === this.discipline()),
  );
  readonly editable = computed(() => isEightDActive(this.report().status));

  readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(250)]],
    type: ['corrective' as QmcActionType, [Validators.required]],
    description: [''],
    assignee_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    target_date: [''],
  });

  readonly completeForm = this.fb.group({
    evidence_notes: [''],
    evidence_document_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
  });

  constructor() {
    effect(() => this.form.controls.type.setValue(this.defaultType()));
  }

  statusColor(status: string): string {
    return colorOf(ACTION_STATUS_COLORS, status);
  }

  /** The body of the add call: the discipline and the type are fixed by the tracker. */
  payload(): QmcEightDActionPayload {
    const value = this.form.getRawValue();
    return {
      discipline: this.discipline(),
      type: value.type,
      title: value.title.trim(),
      description: textOrNull(value.description),
      assignee_id: uuidOrNull(value.assignee_id),
      target_date: textOrNull(value.target_date),
    };
  }

  async add(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.error.set(null);
    const outcome = await this.store.addAction(this.report().id, this.payload());
    if (this.notifier.outcome(outcome)) {
      this.form.reset({
        title: '',
        type: this.defaultType(),
        description: '',
        assignee_id: '',
        target_date: '',
      });
    } else {
      this.error.set(outcome.error);
    }
  }

  startCompleting(action: QmcEightDAction): void {
    this.completeForm.reset({
      evidence_notes: action.evidence_notes ?? '',
      evidence_document_id: action.evidence_document_id ?? '',
    });
    this.completing.set(action.id);
  }

  async complete(action: QmcEightDAction): Promise<void> {
    const value = this.completeForm.getRawValue();
    const outcome = await this.store.completeAction(this.report().id, action.id, {
      evidence_notes: textOrNull(value.evidence_notes),
      evidence_document_id: uuidOrNull(value.evidence_document_id),
    });
    if (this.notifier.outcome(outcome)) {
      this.completing.set(null);
    }
  }

  async cancelAction(action: QmcEightDAction): Promise<void> {
    this.notifier.outcome(
      await this.store.updateAction(this.report().id, action.id, { status: 'cancelled' }),
    );
  }
}
