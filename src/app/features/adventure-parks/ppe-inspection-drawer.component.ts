import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AP_ANNUAL_CHECK_ITEM_KEYS,
  AP_DAILY_CHECK_ITEM_KEYS,
  AP_INSPECTION_OUTCOMES,
  AP_INSPECTION_TYPES,
  ApInspectionChecklistItem,
  ApInspectionOutcome,
  ApInspectionType,
  ApPpe,
} from '@core';
import { SignaturePadComponent, TranslatePipe } from '@shared';
import { blankToNull, todayParam } from './adventure-parks.util';
import { PpeStore } from './ppe.store';

/**
 * Inspection history of a PPE item (daily visual, annual EN 365, incident) and the form to record a new inspection: the
 * checklist of the type, the outcome, the inspector and licence (mandatory for the annual EN 365 inspection) and a signature.
 * A failed inspection puts the item in maintenance; a passed annual inspection unlocks it.
 */
@Component({
  selector: 'app-ap-ppe-inspection-drawer',
  imports: [
    FormsModule,
    SignaturePadComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="ppe() !== null"
      [nzTitle]="
        'adventureParks.inspection.title' | translate: { serial: ppe()?.serial_code ?? '' }
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <div class="bar">
          <button nz-button nzType="primary" type="button" data-test="record" (click)="openForm()">
            {{ 'adventureParks.inspection.record' | translate }}
          </button>
        </div>
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.inspections()"
          [nzShowPagination]="false"
          [nzNoResult]="'adventureParks.inspection.empty' | translate"
          data-test="history"
        >
          <thead>
            <tr>
              <th>{{ 'adventureParks.field.date' | translate }}</th>
              <th>{{ 'adventureParks.field.inspectionType' | translate }}</th>
              <th>{{ 'adventureParks.field.outcome' | translate }}</th>
              <th>{{ 'adventureParks.field.inspector' | translate }}</th>
              <th>{{ 'adventureParks.field.nextInspectionDue' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.inspected_on }}</td>
                <td>{{ 'adventureParks.inspectionType.' + row.inspection_type | translate }}</td>
                <td>
                  <nz-tag [nzColor]="row.outcome === 'PASS' ? 'green' : 'red'">{{
                    'adventureParks.inspectionOutcome.' + row.outcome | translate
                  }}</nz-tag>
                </td>
                <td>
                  {{ row.inspector_name }}
                  @if (row.inspector_license_number) {
                    <span class="muted">{{ row.inspector_license_number }}</span>
                  }
                </td>
                <td>{{ row.next_due_date }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'adventureParks.inspection.record' | translate"
      [nzOkText]="'adventureParks.action.save' | translate"
      [nzCancelText]="'adventureParks.action.cancel' | translate"
      [nzOkDisabled]="!canSave()"
      [nzOkLoading]="saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form" data-test="inspection-form">
          <label class="field" for="ap-insp-type">
            <span>{{ 'adventureParks.field.inspectionType' | translate }}</span>
            <nz-select nzId="ap-insp-type" [ngModel]="type()" (ngModelChange)="setType($event)">
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.inspectionType.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-insp-outcome">
            <span>{{ 'adventureParks.field.outcome' | translate }}</span>
            <nz-select
              nzId="ap-insp-outcome"
              [ngModel]="outcome()"
              (ngModelChange)="outcome.set($event)"
            >
              @for (value of outcomes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'adventureParks.inspectionOutcome.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ap-insp-date">
            <span>{{ 'adventureParks.field.date' | translate }}</span>
            <input
              id="ap-insp-date"
              nz-input
              type="date"
              [ngModel]="inspectedOn()"
              (ngModelChange)="inspectedOn.set($event)"
            />
          </label>
          <label class="field" for="ap-insp-inspector">
            <span>{{ 'adventureParks.field.inspector' | translate }}</span>
            <input
              id="ap-insp-inspector"
              nz-input
              [ngModel]="inspector()"
              (ngModelChange)="inspector.set($event)"
            />
          </label>
          <label class="field" for="ap-insp-license">
            <span>{{ 'adventureParks.field.licenseNumber' | translate }}</span>
            <input
              id="ap-insp-license"
              nz-input
              data-test="license"
              [ngModel]="license()"
              (ngModelChange)="license.set($event)"
            />
            @if (isAnnual()) {
              <small class="muted">{{
                'adventureParks.inspection.licenseRequired' | translate
              }}</small>
            }
          </label>
          <fieldset class="checklist">
            <legend>{{ 'adventureParks.inspection.checklist' | translate }}</legend>
            @for (item of checklist(); track item.key) {
              <div class="row">
                <nz-switch
                  [nzId]="'ap-insp-' + item.key"
                  [ngModel]="item.ok"
                  (ngModelChange)="setOk(item.key, $event)"
                ></nz-switch>
                <label [for]="'ap-insp-' + item.key">{{
                  checkLabelKey(item.key) | translate
                }}</label>
              </div>
            }
          </fieldset>
          <label class="field" for="ap-insp-notes">
            <span>{{ 'adventureParks.field.notes' | translate }}</span>
            <textarea
              id="ap-insp-notes"
              nz-input
              rows="2"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            ></textarea>
          </label>
          <app-signature-pad (signatureChange)="signature.set($event)"></app-signature-pad>
          @if (error(); as key) {
            <nz-alert
              nzType="error"
              nzShowIcon
              data-test="inspection-error"
              [nzMessage]="key | translate"
            ></nz-alert>
          }
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .bar {
      margin-bottom: 12px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 13px;
    }
    .checklist {
      border: 1px solid var(--ant-border-color-split, #f0f0f0);
      border-radius: 6px;
      padding: 8px 12px;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 4px 0;
    }
    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }
  `,
})
export class PpeInspectionDrawerComponent {
  protected readonly store = inject(PpeStore);

  readonly ppe = input<ApPpe | null>(null);
  readonly closed = output<void>();

  protected readonly types = AP_INSPECTION_TYPES;
  protected readonly outcomes = AP_INSPECTION_OUTCOMES;
  protected readonly formOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly type = signal<ApInspectionType>('ANNUAL_EN365');
  protected readonly outcome = signal<ApInspectionOutcome>('PASS');
  protected readonly inspectedOn = signal(todayParam());
  protected readonly inspector = signal('');
  protected readonly license = signal('');
  protected readonly notes = signal('');
  protected readonly signature = signal<string | null>(null);
  protected readonly checklist = signal<ApInspectionChecklistItem[]>([]);

  protected readonly isAnnual = computed(() => this.type() === 'ANNUAL_EN365');
  protected readonly canSave = computed(
    () =>
      this.inspectedOn() !== '' &&
      !this.saving() &&
      (!this.isAnnual() || this.license().trim() !== ''),
  );

  constructor() {
    effect(() => {
      const ppe = this.ppe();
      if (ppe !== null) {
        void this.store.loadInspections(ppe.id);
      }
    });
    effect(() => {
      this.resetChecklist(this.type());
    });
  }

  protected checkLabelKey(key: string): string {
    return this.isAnnual()
      ? `adventure_parks.annual_check.${key}`
      : `adventure_parks.daily_check.${key}`;
  }

  protected openForm(): void {
    this.error.set(null);
    this.outcome.set('PASS');
    this.inspectedOn.set(todayParam());
    this.formOpen.set(true);
  }

  protected setType(type: ApInspectionType): void {
    this.type.set(type);
  }

  protected setOk(key: string, ok: boolean): void {
    this.checklist.update((list) =>
      list.map((item) => (item.key === key ? { ...item, ok } : item)),
    );
  }

  protected async save(): Promise<void> {
    const ppe = this.ppe();
    if (ppe === null || !this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const outcome = await this.store.recordInspection(ppe.id, {
      inspection_type: this.type(),
      outcome: this.outcome(),
      inspected_on: this.inspectedOn(),
      inspector_name: blankToNull(this.inspector()),
      inspector_license_number: blankToNull(this.license()),
      signature: this.signature(),
      notes: blankToNull(this.notes()),
      checklist: this.type() === 'INCIDENT' ? [] : this.checklist(),
    });
    this.saving.set(false);
    if (outcome.ok) {
      this.formOpen.set(false);
      await this.store.loadInspections(ppe.id);
    } else {
      this.error.set(outcome.errorKey);
    }
  }

  private resetChecklist(type: ApInspectionType): void {
    const lookups = this.store.lookups();
    const keys =
      type === 'ANNUAL_EN365'
        ? (lookups?.annual_check_items.map((item) => item.key) ?? [...AP_ANNUAL_CHECK_ITEM_KEYS])
        : (lookups?.daily_check_items.map((item) => item.key) ?? [...AP_DAILY_CHECK_ITEM_KEYS]);
    this.checklist.set(keys.map((key) => ({ key, ok: true })));
  }
}
