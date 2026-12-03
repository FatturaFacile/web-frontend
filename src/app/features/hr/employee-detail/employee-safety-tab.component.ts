import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { EmployeeResource, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { HsePpeDrawerComponent } from '../../hse/hse-ppe-drawer.component';
import { FitnessOutcome } from '../../hse/hse.models';
import { certificateKey, FITNESS_KEYS } from '../../hse/hse.utils';
import { Employee360Store } from './employee-360.store';
import { safetyRoleKey } from './employee-360.utils';
import { ExpiryTagComponent } from './expiry-tag.component';
import { SectionStateComponent } from './section-state.component';

/**
 * Safety and PPE tab: the safety appointments (with a warning when the certificate the role needs is missing or expired),
 * the certificates, the PPE hand-overs (issued through the HSE drawer) and the physician's judgments of the medical visits.
 */
@Component({
  selector: 'app-employee-safety-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDividerModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    ExpiryTagComponent,
    HsePpeDrawerComponent,
    SectionStateComponent,
  ],
  template: `
    <h4 class="mb-2">{{ 'HCM_MD.SAFETY_APPOINTMENTS' | translate }}</h4>
    <app-section-state [loading]="store.appointments.loading()" [error]="store.appointments.error()">
      @for (appointment of lacking(); track appointment.id) {
        <nz-alert nzType="warning" nzShowIcon class="mb-2" data-testid="missing-certificate" [nzMessage]="'HCM_MD.MISSING_CERTIFICATE' | translate" [nzDescription]="missingDescription" >
          <ng-template #missingDescription>
            {{ roleKey(appointment.role) | translate }}:
            @for (type of appointment.missing_certificate_types; track type) {
              <nz-tag nzColor="orange">{{ certKey(type) | translate }}</nz-tag>
            }
          </ng-template>
        </nz-alert>
      }
      <nz-table #appointments [nzData]="store.appointments.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'HCM360.ROLE' | translate }}</th>
            <th>{{ 'HCM_MD.VALID_FROM' | translate }}</th>
            <th>{{ 'HCM_MD.VALID_TO' | translate }}</th>
            <th>{{ 'HCM_MD.APPOINTING_DOCUMENT' | translate }}</th>
            <th>{{ 'hrmCommon.statusCol' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (appointment of appointments.data; track appointment.id) {
            <tr data-testid="appointment-row">
              <td>{{ roleKey(appointment.role) | translate }}</td>
              <td>{{ appointment.valid_from | date: 'mediumDate' }}</td>
              <td>
                {{ appointment.valid_to | date: 'mediumDate' }}
                @if (appointment.valid_to) {
                  <app-expiry-tag [date]="appointment.valid_to" />
                }
              </td>
              <td>{{ appointment.appointing_document_reference }}</td>
              <td>
                @if (appointment.revoked_at) {
                  <nz-tag nzColor="default">{{ 'HCM360.APPOINTMENT_REVOKED' | translate }}</nz-tag>
                } @else if (appointment.is_active) {
                  <nz-tag nzColor="green">{{ 'hrmCommon.status.active' | translate }}</nz-tag>
                } @else {
                  <nz-tag nzColor="default">{{ 'hrmCommon.status.expired' | translate }}</nz-tag>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-divider />
    <h4 class="mb-2">{{ 'HCM360.CERTIFICATES' | translate }}</h4>
    <app-section-state [loading]="store.certificates.loading()" [error]="store.certificates.error()">
      <nz-table #certificates [nzData]="store.certificates.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'hrmCommon.type' | translate }}</th>
            <th>{{ 'HCM360.CERTIFICATE_NUMBER' | translate }}</th>
            <th>{{ 'HCM360.PROVIDER' | translate }}</th>
            <th>{{ 'hrmEmp.issueDate' | translate }}</th>
            <th>{{ 'hrmEmp.expiryDate' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (certificate of certificates.data; track certificate.id) {
            <tr data-testid="certificate-row">
              <td>{{ certKey(certificate.certificate_type) | translate }}</td>
              <td>{{ certificate.certificate_number }}</td>
              <td>{{ certificate.training_provider_name }}</td>
              <td>{{ certificate.issued_at | date: 'mediumDate' }}</td>
              <td>
                {{ certificate.expires_at | date: 'mediumDate' }}
                <app-expiry-tag [date]="certificate.expires_at" />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-divider />
    <div class="flex justify-between items-center mb-2">
      <h4 class="m-0">{{ 'HSE.NAV_PPE' | translate }}</h4>
      @if (canWriteHse()) {
        <button nz-button nzType="primary" nzSize="small" type="button" data-testid="issue-ppe" (click)="ppeOpen.set(true)">
          {{ 'HCM360.ISSUE_PPE' | translate }}
        </button>
      }
    </div>
    <app-section-state [loading]="store.ppe.loading()" [error]="store.ppe.error()">
      <nz-table #ppe [nzData]="store.ppe.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'HCM360.HANDED_OVER_AT' | translate }}</th>
            <th>{{ 'HCM360.QUANTITY' | translate }}</th>
            <th>{{ 'HCM360.CE_STANDARD' | translate }}</th>
            <th>{{ 'HCM360.REPLACEMENT_DUE' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (distribution of ppe.data; track distribution.id) {
            <tr data-testid="ppe-row">
              <td>{{ distribution.handed_over_at | date: 'medium' }}</td>
              <td>{{ distribution.quantity }}</td>
              <td>{{ distribution.ce_marking_standard }}</td>
              <td>
                {{ distribution.replacement_due_at | date: 'mediumDate' }}
                @if (distribution.replacement_due_at) {
                  <app-expiry-tag [date]="distribution.replacement_due_at" />
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <nz-divider />
    <h4 class="mb-2">{{ 'HCM360.MEDICAL_VISITS' | translate }}</h4>
    <app-section-state [loading]="store.visits.loading()" [error]="store.visits.error()">
      <nz-table #visits [nzData]="store.visits.data()" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'HCM360.VISIT_DATE' | translate }}</th>
            <th>{{ 'HCM360.DOCTOR' | translate }}</th>
            <th>{{ 'HCM360.FITNESS' | translate }}</th>
            <th>{{ 'HCM360.RESTRICTIONS' | translate }}</th>
            <th>{{ 'HCM360.NEXT_VISIT' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (visit of visits.data; track visit.id) {
            <tr data-testid="visit-row">
              <td>{{ visit.visit_date | date: 'mediumDate' }}</td>
              <td>{{ visit.doctor_name }}</td>
              <td>{{ fitnessKey(visit.fitness_outcome) | translate }}</td>
              <td>{{ visit.restrictions_summary }}</td>
              <td>
                {{ visit.next_visit_due_date | date: 'mediumDate' }}
                @if (visit.next_visit_due_date) {
                  <app-expiry-tag [date]="visit.next_visit_due_date" />
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-section-state>

    <app-hse-ppe-drawer
      [open]="ppeOpen()"
      [employeeId]="employee().id"
      [employeeName]="employee().full_name"
      [jurisdiction]="jurisdiction()"
      (closed)="ppeOpen.set(false)"
      (issued)="onIssued()"
    />
  `,
})
export class EmployeeSafetyTabComponent {
  protected readonly store = inject(Employee360Store);
  private readonly permissions = inject(PermissionsService);

  readonly employee = input.required<EmployeeResource>();

  protected readonly ppeOpen = signal(false);
  protected readonly canWriteHse = computed(() => this.permissions.canWrite('hse'));
  /** Active appointments whose required certificate is missing or expired. */
  protected readonly lacking = computed(() => this.store.appointments.data().filter((a) => a.lacks_valid_certificate && !a.revoked_at));
  /** A Swiss permit read through from payroll marks a Swiss employee; everybody else follows the Italian regime. */
  protected readonly jurisdiction = computed<'IT' | 'CH'>(() => (this.employee().swiss_permit ? 'CH' : 'IT'));

  constructor() {
    effect(() => {
      this.employee();
      untracked(() => void this.store.loadSafety());
    });
  }

  protected roleKey(role: string): string {
    return safetyRoleKey(role);
  }

  protected certKey(type: string): string {
    return certificateKey(type);
  }

  protected fitnessKey(outcome: string): string {
    return FITNESS_KEYS[outcome as FitnessOutcome] ?? outcome;
  }

  protected onIssued(): void {
    void this.store.loadSafety(true);
  }
}
