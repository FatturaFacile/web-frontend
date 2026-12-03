import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { I18nService, ScMasterEntity, ScMasterRecord } from '@core';
import { TranslatePipe } from '@shared';
import { SurgeryLookupStore, SurgeryMasterStore } from './surgery-clinic.stores';
import { SC_MASTER_FIELDS, ScMasterField, valueOf } from './surgery-master.fields';
import { errorText, ScOutcome } from './surgery-clinic.util';
import {
  ScFeedback,
  SurgeryFeedbackComponent,
  SurgeryStatusTagComponent,
} from './surgery-shared.components';

/**
 * Table and form of one master data entity of the clinic (rooms and recovery beds, staff, kits, fee rules, payer conventions, implant stock lots). The
 * columns and fields come from `SC_MASTER_FIELDS`; every label is a dictionary key. Kits also record a sterilisation cycle.
 */
@Component({
  selector: 'app-surgery-master-table',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    ReactiveFormsModule,
    SurgeryFeedbackComponent,
    SurgeryStatusTagComponent,
    TranslatePipe,
  ],
  providers: [SurgeryMasterStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-surgery-feedback [feedback]="feedback()" />
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" class="touch" data-test="add" (click)="openForm(null)">
        {{ 'SURGERY.UI.btn.add' | translate }}
      </button>
    </div>

    <nz-table
      #table
      [nzData]="store.records()"
      [nzLoading]="store.loading()"
      [nzShowPagination]="false"
      nzSize="small"
      data-test="master-table"
    >
      <thead>
        <tr>
          @for (field of columns(); track field.name) {
            <th>{{ field.label | translate }}</th>
          }
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track $index) {
          <tr>
            @for (field of columns(); track field.name) {
              <td>
                @if (field.kind === 'select' && field.enumName) {
                  @if (cell(row, field.name); as value) {
                    <app-surgery-status-tag [enumName]="field.enumName" [value]="value" />
                  }
                } @else if (field.kind === 'switch') {
                  {{
                    (cell(row, field.name) === 'true' ? 'SURGERY.UI.btn.yes' : 'SURGERY.UI.btn.no')
                      | translate
                  }}
                } @else {
                  {{ cell(row, field.name) }}
                }
              </td>
            }
            <td>
              @if (!isGlobal(row)) {
                <button nz-button nzSize="small" data-test="edit" (click)="openForm(row)">
                  {{ 'SURGERY.UI.btn.edit' | translate }}
                </button>
                @if (entity() === 'kits') {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="sterilize"
                    (click)="openSterilize(row)"
                  >
                    {{ 'SURGERY.UI.master.sterilize' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  data-test="delete"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'SURGERY.UI.master.confirmDelete' | translate"
                  (nzOnConfirm)="remove(row)"
                >
                  {{ 'SURGERY.UI.btn.delete' | translate }}
                </button>
              } @else {
                <span class="hint">{{ 'SURGERY.UI.master.global' | translate }}</span>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'SURGERY.UI.master.formTitle' | translate"
      [nzOkText]="'SURGERY.UI.btn.save' | translate"
      [nzCancelText]="'SURGERY.UI.btn.cancel' | translate"
      [nzOkDisabled]="form().invalid"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as message) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="message"
          ></nz-alert>
        }
        <form [formGroup]="form()" class="form-grid" data-test="master-form">
          @for (field of formFields(); track field.name) {
            <label
              class="field"
              [class.inline]="field.kind === 'switch'"
              [attr.for]="'sc-mf-' + field.name"
            >
              <span>{{ field.label | translate }}</span>
              @switch (field.kind) {
                @case ('number') {
                  <nz-input-number
                    [nzId]="'sc-mf-' + field.name"
                    [nzMin]="0"
                    [formControlName]="field.name"
                  ></nz-input-number>
                }
                @case ('select') {
                  <nz-select
                    [nzId]="'sc-mf-' + field.name"
                    [nzAllowClear]="!field.required"
                    [formControlName]="field.name"
                  >
                    @for (option of field.options ?? []; track option) {
                      <nz-option
                        [nzValue]="option"
                        [nzLabel]="'SURGERY.V.' + field.enumName + '.' + option | translate"
                      ></nz-option>
                    }
                  </nz-select>
                }
                @case ('switch') {
                  <nz-switch
                    [nzId]="'sc-mf-' + field.name"
                    [formControlName]="field.name"
                  ></nz-switch>
                }
                @case ('tags') {
                  <nz-select
                    [nzId]="'sc-mf-' + field.name"
                    nzMode="tags"
                    [formControlName]="field.name"
                  ></nz-select>
                }
                @case ('date') {
                  <input
                    nz-input
                    [id]="'sc-mf-' + field.name"
                    type="date"
                    [formControlName]="field.name"
                  />
                }
                @default {
                  <input
                    nz-input
                    [id]="'sc-mf-' + field.name"
                    [attr.type]="field.kind === 'email' ? 'email' : 'text'"
                    [formControlName]="field.name"
                  />
                }
              }
            </label>
          }
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="sterilizeOpen()"
      [nzTitle]="'SURGERY.UI.master.sterilizeTitle' | translate"
      [nzOkText]="'SURGERY.UI.btn.save' | translate"
      [nzCancelText]="'SURGERY.UI.btn.cancel' | translate"
      [nzOkDisabled]="autoclave.invalid"
      (nzOnOk)="sterilize()"
      (nzOnCancel)="sterilizeOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form-grid" data-test="sterilize-form">
          <label class="field" for="sc-ster-autoclave">
            <span>{{ 'SURGERY.UI.master.autoclave' | translate }}</span>
            <input nz-input id="sc-ster-autoclave" [formControl]="autoclave" maxlength="60" />
          </label>
          <label class="field inline" for="sc-ster-passed">
            <nz-switch nzId="sc-ster-passed" [formControl]="passed"></nz-switch>
            <span>{{ 'SURGERY.UI.master.cyclePassed' | translate }}</span>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class SurgeryMasterTableComponent {
  protected readonly store = inject(SurgeryMasterStore);
  private readonly lookups = inject(SurgeryLookupStore);
  private readonly i18n = inject(I18nService);

  readonly entity = input.required<ScMasterEntity>();

  protected readonly feedback = signal<ScFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly sterilizeOpen = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly editing = signal<ScMasterRecord | null>(null);
  protected readonly form = signal(new FormGroup({}));
  protected readonly autoclave = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required],
  });
  protected readonly passed = new FormControl(true, { nonNullable: true });

  protected readonly fields = computed<readonly ScMasterField[]>(
    () => SC_MASTER_FIELDS[this.entity()],
  );
  protected readonly columns = computed(() => this.fields().filter((field) => field.column));
  protected readonly formFields = computed(() => this.fields().filter((field) => !field.readOnly));
  protected readonly loadError = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });

  constructor() {
    effect(() => {
      void this.store.load(this.entity());
    });
  }

  protected cell(row: ScMasterRecord, name: string): string {
    return valueOf(row, name);
  }

  protected isGlobal(row: ScMasterRecord): boolean {
    return 'is_global' in row && row.is_global === true;
  }

  protected openForm(row: ScMasterRecord | null): void {
    const controls: Record<string, FormControl<unknown>> = {};
    for (const field of this.formFields()) {
      const raw = row ? (row as unknown as Record<string, unknown>)[field.name] : undefined;
      const initial =
        raw ??
        (field.kind === 'switch'
          ? true
          : field.kind === 'tags'
            ? []
            : field.kind === 'number'
              ? null
              : '');
      controls[field.name] = new FormControl(initial, {
        validators: field.required ? [Validators.required] : [],
      });
    }
    this.editing.set(row);
    this.form.set(new FormGroup(controls));
    this.formError.set(null);
    this.formOpen.set(true);
    void this.lookups.load();
  }

  protected async save(): Promise<void> {
    const raw = this.form().getRawValue() as Record<string, unknown>;
    const payload: Record<string, unknown> = {};
    for (const [name, value] of Object.entries(raw)) {
      payload[name] = value === '' ? null : value;
    }
    const outcome: ScOutcome = await this.store.save(payload, this.editing()?.id ?? null);
    if (outcome.ok) {
      this.formOpen.set(false);
      await this.lookups.load(true);
    } else {
      this.formError.set(errorText(outcome, (key, params) => this.i18n.translate(key, params)));
    }
    this.feedback.set({ outcome, successKey: 'SURGERY.MSG.master_saved' });
  }

  protected async remove(row: ScMasterRecord): Promise<void> {
    this.feedback.set({
      outcome: await this.store.remove(row.id),
      successKey: 'SURGERY.MSG.master_deleted',
    });
  }

  protected openSterilize(row: ScMasterRecord): void {
    this.editing.set(row);
    this.autoclave.reset('');
    this.passed.reset(true);
    this.sterilizeOpen.set(true);
  }

  protected async sterilize(): Promise<void> {
    const kit = this.editing();
    if (!kit) {
      return;
    }
    const outcome = await this.store.sterilize(kit.id, {
      autoclave_ref: this.autoclave.value,
      passed: this.passed.value,
    });
    if (outcome.ok) {
      this.sterilizeOpen.set(false);
      await this.lookups.load(true);
    }
    this.feedback.set({ outcome, successKey: 'SURGERY.MSG.kit_sterilized' });
  }
}
