import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { EmployeeResource, I18nService, PayrollEmployeeProfilePayload } from '@core';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../shared/hr-http.util';
import { EmployeeBankDetailsComponent } from './employee-bank-details.component';
import { ContactSave, EmployeeEmergencyContactsComponent } from './employee-emergency-contacts.component';
import { PermitSave, EmployeeResidencePermitsComponent } from './employee-residence-permits.component';
import { EmployeeStatusDialogComponent } from './employee-status-dialog.component';
import { EmployeeStatusTagComponent } from './employee-status-tag.component';
import { EmployeeStatusTimelineComponent } from './employee-status-timeline.component';
import { Employee360Store } from './employee-360.store';
import { OPENABLE_STATUSES, StatusAction, StatusPeriodPayload } from './employee-360.models';
import { availableStatusActions } from './employee-360.utils';
import { SectionStateComponent } from './section-state.component';

const ACTION_LABELS: Readonly<Record<StatusAction, string>> = {
  suspend: 'HCM_MD.SUSPEND',
  reinstate: 'HCM_MD.REINSTATE',
  parental_start: 'HCM_MD.START_PARENTAL_LEAVE',
  parental_end: 'HCM_MD.END_PARENTAL_LEAVE',
};

/**
 * Profile tab of the employee file: personal data, organisation, identifiers and bank details, emergency contacts,
 * residence permits and the status history with the lifecycle actions. Loads its sections when it is first shown.
 */
@Component({
  selector: 'app-employee-profile-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzButtonModule,
    NzDescriptionsModule,
    NzDividerModule,
    NzTagModule,
    TranslatePipe,
    EmployeeBankDetailsComponent,
    EmployeeEmergencyContactsComponent,
    EmployeeResidencePermitsComponent,
    EmployeeStatusDialogComponent,
    EmployeeStatusTagComponent,
    EmployeeStatusTimelineComponent,
    SectionStateComponent,
  ],
  template: `
    @let e = employee();
    <h4 class="mb-2">{{ 'HCM360.PERSONAL_DATA' | translate }}</h4>
    <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 3 }" data-testid="personal-data">
      <nz-descriptions-item [nzTitle]="'hrmRecruiting.firstName' | translate">{{ e.first_name }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmRecruiting.lastName' | translate">{{ e.last_name }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmSelfService.employeeNumber' | translate">{{ e.employee_number }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmSelfService.workEmail' | translate">{{ e.work_email }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmEmp.personalEmail' | translate">{{ e.personal_email }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM360.PHONE' | translate">{{ e.phone }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM_MD.EU_CITIZEN' | translate">
        <nz-tag data-testid="eu-flag" [nzColor]="e.is_eu_eea_ch_citizen === true ? 'green' : e.is_eu_eea_ch_citizen === false ? 'orange' : 'default'">
          {{ citizenKey() | translate }}
        </nz-tag>
      </nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM360.RESIDENCE_COUNTRY' | translate">{{ store.payroll.data()?.residence_country }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM360.ADDRESS' | translate">{{ address() }}</nz-descriptions-item>
    </nz-descriptions>

    <nz-divider />
    <h4 class="mb-2">{{ 'HCM360.ORGANISATION' | translate }}</h4>
    <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 3 }" data-testid="organisation">
      <nz-descriptions-item [nzTitle]="'HCM360.DEPARTMENT' | translate">{{ store.org.data().department }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM360.POSITION' | translate">{{ store.org.data().position }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'HCM360.MANAGER' | translate">{{ store.org.data().manager }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmSelfService.employmentType' | translate">{{ 'hrmEmp.employmentType.' + e.employment_type | translate }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmSelfService.fte' | translate">{{ e.fte_ratio }}</nz-descriptions-item>
      <nz-descriptions-item [nzTitle]="'hrmSelfService.hireDate' | translate">{{ e.hire_date | date: 'mediumDate' }}</nz-descriptions-item>
    </nz-descriptions>

    <nz-divider />
    <app-section-state [loading]="store.payroll.loading()" [error]="payrollFailure()">
      <app-employee-bank-details
        [profile]="store.payroll.data()"
        [error]="store.payroll.error()"
        [canWrite]="canWrite()"
        [saving]="saving()"
        (save)="saveBank($event)"
      />
    </app-section-state>

    <nz-divider />
    <app-section-state [loading]="store.contacts.loading()" [error]="store.contacts.error()">
      <app-employee-emergency-contacts
        [contacts]="store.contacts.data()"
        [canWrite]="canWrite()"
        [saving]="saving()"
        (save)="saveContact($event)"
        (remove)="removeContact($event)"
      />
    </app-section-state>

    <nz-divider />
    <app-section-state [loading]="store.permits.loading()" [error]="store.permits.error()">
      <app-employee-residence-permits
        [permits]="store.permits.data()"
        [swissPermit]="e.swiss_permit ?? null"
        [isEuCitizen]="e.is_eu_eea_ch_citizen ?? null"
        [canWrite]="canWrite()"
        [saving]="saving()"
        (save)="savePermit($event)"
        (remove)="removePermit($event)"
      />
    </app-section-state>

    <nz-divider />
    <div class="flex justify-between items-center mb-2">
      <span>
        <strong>{{ 'hrmSelfService.employmentStatus' | translate }}:</strong>
        <app-employee-status-tag class="ml-2" [value]="e.employment_status" />
      </span>
      @if (canWrite()) {
        <span data-testid="status-actions">
          @for (action of actions(); track action) {
            <button nz-button nzSize="small" type="button" class="ml-2" [attr.data-testid]="'status-' + action" (click)="pendingAction.set(action)">
              {{ labelKey(action) | translate }}
            </button>
          }
        </span>
      }
    </div>
    <app-employee-status-timeline [employee]="e" />
    <app-employee-status-dialog
      [action]="pendingAction()"
      [saving]="saving()"
      (confirmed)="changeStatus($event.action, $event.payload)"
      (cancelled)="pendingAction.set(null)"
    />
  `,
})
export class EmployeeProfileTabComponent {
  protected readonly store = inject(Employee360Store);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly employee = input.required<EmployeeResource>();
  readonly canWrite = input(false);
  /** The employee changed (a lifecycle action ran): the page reloads it. */
  readonly changed = output<void>();

  private readonly contactsView = viewChild(EmployeeEmergencyContactsComponent);
  private readonly permitsView = viewChild(EmployeeResidencePermitsComponent);
  private readonly bankView = viewChild(EmployeeBankDetailsComponent);

  protected readonly saving = signal(false);
  protected readonly pendingAction = signal<StatusAction | null>(null);

  protected readonly actions = computed(() => availableStatusActions(this.employee().employment_status, OPENABLE_STATUSES));
  protected readonly citizenKey = computed(() => {
    const flag = this.employee().is_eu_eea_ch_citizen;

    return flag === true ? 'HCM360.CITIZEN_YES' : flag === false ? 'HCM360.CITIZEN_NO' : 'HCM360.CITIZEN_UNKNOWN';
  });
  protected readonly address = computed(() => {
    const profile = this.store.payroll.data();

    return profile ? [[profile.street, profile.house_number].filter(Boolean).join(' '), [profile.postal_code, profile.city].filter(Boolean).join(' ')].filter((part) => part !== '').join(', ') : '';
  });
  /** A payroll profile that cannot be read is explained by the bank details block itself, not by the wrapper. */
  protected readonly payrollFailure = computed(() => (this.store.payroll.error() === 'failed' ? 'failed' : null));

  constructor() {
    effect(() => {
      const employee = this.employee();

      // Sections load once per employee; the store forgets them when the page shows another one.
      untracked(() => {
        void this.store.loadContacts();
        void this.store.loadPermits();
        void this.store.loadPayroll();
        void this.store.loadOrg(employee);
      });
    });
  }

  protected labelKey(action: StatusAction): string {
    return ACTION_LABELS[action];
  }

  protected async saveContact(event: ContactSave): Promise<void> {
    await this.run(() => this.store.saveContact(event.payload, event.id ?? undefined), 'hrmCommon.saved', () => this.contactsView()?.close());
  }

  protected async removeContact(contactId: string): Promise<void> {
    await this.run(() => this.store.removeContact(contactId), 'hrmCommon.deleted');
  }

  protected async savePermit(event: PermitSave): Promise<void> {
    await this.run(() => this.store.savePermit(event.payload, event.id ?? undefined), 'hrmCommon.saved', () => this.permitsView()?.close());
  }

  protected async removePermit(permitId: string): Promise<void> {
    await this.run(() => this.store.removePermit(permitId), 'hrmCommon.deleted');
  }

  protected async saveBank(payload: PayrollEmployeeProfilePayload): Promise<void> {
    this.saving.set(true);

    try {
      await this.store.saveBankDetails(payload);
      this.bankView()?.close();
      this.message.success(this.i18n.translate('hrmCommon.saved'));
    } catch (err) {
      // A 422 on the IBAN or the QR-IBAN is shown on the field; anything else is a toast.
      if (!this.bankView()?.showServerErrors(err)) {
        reportHttpError(err, this.message, this.i18n);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async changeStatus(action: StatusAction, payload: StatusPeriodPayload): Promise<void> {
    await this.run(
      async () => {
        await this.store.changeStatus(action, payload);
        this.pendingAction.set(null);
        this.changed.emit();
      },
      'HCM360.STATUS_DONE',
    );
  }

  private async run(work: () => Promise<unknown>, successKey: string, onSuccess?: () => void): Promise<void> {
    this.saving.set(true);

    try {
      await work();
      onSuccess?.();
      this.message.success(this.i18n.translate(successKey));
    } catch (err) {
      reportHttpError(err, this.message, this.i18n);
    } finally {
      this.saving.set(false);
    }
  }
}
