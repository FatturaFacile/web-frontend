import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { EmployeeEmergencyContact } from '@core';
import { IconActionDirective, ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { EmergencyContactPayload } from './employee-360.models';
import { phoneValidator } from './employee-360.utils';

export interface ContactSave {
  payload: EmergencyContactPayload;
  /** Set when an existing contact is edited. */
  id: string | null;
}

/** Emergency contacts of the employee: the list ordered by priority and the create/edit form (presentation only). */
@Component({
  selector: 'app-employee-emergency-contacts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    IconActionDirective,
    ModalActionsDirective,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <div class="flex justify-between items-center mb-2">
      <h4 class="m-0">{{ 'HCM_MD.EMERGENCY_CONTACTS' | translate }}</h4>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" type="button" data-testid="add-contact" (click)="openForm(null)">
          {{ 'HCM360.ADD_CONTACT' | translate }}
        </button>
      }
    </div>
    <nz-table #table [nzData]="contacts()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
      <thead>
        <tr>
          <th>{{ 'HCM_MD.PRIORITY' | translate }}</th>
          <th>{{ 'hrmCommon.name' | translate }}</th>
          <th>{{ 'HCM_MD.RELATIONSHIP' | translate }}</th>
          <th>{{ 'HCM360.PHONE' | translate }}</th>
          <th>{{ 'HCM360.EMAIL' | translate }}</th>
          @if (canWrite()) {
            <th>{{ 'hrmCommon.actions' | translate }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (contact of table.data; track contact.id) {
          <tr data-testid="contact-row">
            <td>{{ contact.priority }}</td>
            <td>{{ contact.name }}</td>
            <td>{{ contact.relationship }}</td>
            <td>
              {{ contact.phone }}
              @if (contact.alternate_phone) {
                <br /><span class="text-secondary">{{ contact.alternate_phone }}</span>
              }
            </td>
            <td>{{ contact.email }}</td>
            @if (canWrite()) {
              <td>
                <button nz-button nzSize="small" type="button" appIconAction="edit" data-testid="edit-contact" (click)="openForm(contact)"></button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  appIconAction="delete"
                  data-testid="delete-contact"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'hrmShared.confirmDelete' | translate"
                  (nzOnConfirm)="remove.emit(contact.id)"
                ></button>
              </td>
            }
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'HCM360.EDIT_CONTACT' : 'HCM360.ADD_CONTACT') | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="submit()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="ec-name">{{ 'hrmCommon.name' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.required' | translate">
              <input nz-input id="ec-name" maxlength="150" formControlName="name" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ec-relationship">{{ 'HCM_MD.RELATIONSHIP' | translate }}</nz-form-label>
            <nz-form-control>
              <input nz-input id="ec-relationship" maxlength="60" formControlName="relationship" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="ec-phone">{{ 'HCM360.PHONE' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.invalidFormat' | translate">
              <input nz-input id="ec-phone" maxlength="30" formControlName="phone" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ec-alt-phone">{{ 'HCM360.ALTERNATE_PHONE' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.invalidFormat' | translate">
              <input nz-input id="ec-alt-phone" maxlength="30" formControlName="alternate_phone" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ec-email">{{ 'HCM360.EMAIL' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.invalidFormat' | translate">
              <input nz-input id="ec-email" type="email" maxlength="190" formControlName="email" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ec-priority">{{ 'HCM_MD.PRIORITY' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.invalidInteger' | translate">
              <input nz-input id="ec-priority" type="number" min="1" max="99" formControlName="priority" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="ec-notes">{{ 'hrmCommon.notes' | translate }}</nz-form-label>
            <nz-form-control>
              <textarea nz-input id="ec-notes" rows="2" maxlength="500" formControlName="notes"></textarea>
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
})
export class EmployeeEmergencyContactsComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly contacts = input<EmployeeEmergencyContact[]>([]);
  readonly canWrite = input(false);
  readonly saving = input(false);
  readonly save = output<ContactSave>();
  readonly remove = output<string>();

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<EmployeeEmergencyContact | null>(null);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    relationship: ['', Validators.maxLength(60)],
    phone: ['', [Validators.required, phoneValidator()]],
    alternate_phone: ['', phoneValidator()],
    email: ['', [Validators.email, Validators.maxLength(190)]],
    priority: [null as number | null, [Validators.min(1), Validators.max(99)]],
    notes: ['', Validators.maxLength(500)],
  });

  /** Opens the form for a new contact (`null`) or for an existing one. */
  protected openForm(contact: EmployeeEmergencyContact | null): void {
    this.editing.set(contact);
    this.form.reset({
      name: contact?.name ?? '',
      relationship: contact?.relationship ?? '',
      phone: contact?.phone ?? '',
      alternate_phone: contact?.alternate_phone ?? '',
      email: contact?.email ?? '',
      priority: contact?.priority ?? null,
      notes: contact?.notes ?? '',
    });
    this.formOpen.set(true);
  }

  /** Closes the form; the parent calls it once the save went through. */
  close(): void {
    this.formOpen.set(false);
  }

  protected submit(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();

      return;
    }

    const value = this.form.getRawValue();

    this.save.emit({
      id: this.editing()?.id ?? null,
      payload: {
        name: value.name.trim(),
        phone: value.phone.trim(),
        relationship: value.relationship.trim() || null,
        alternate_phone: value.alternate_phone.trim() || null,
        email: value.email.trim() || null,
        priority: value.priority,
        notes: value.notes.trim() || null,
      },
    });
  }
}
