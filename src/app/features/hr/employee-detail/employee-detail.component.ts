import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { EmployeeResource, HrApiService, I18nService, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { reportHttpError } from '../shared/hr-http.util';
import { Employee360Tab, EMPLOYEE_360_TABS } from './employee-360.models';
import { Employee360Store } from './employee-360.store';
import { parseTab } from './employee-360.utils';
import { EmployeeAttendanceTabComponent } from './employee-attendance-tab.component';
import { EmployeeContractsComponent } from './employee-contracts.component';
import { EmployeeDocumentsComponent } from './employee-documents.component';
import { EmployeeEditComponent } from './employee-edit.component';
import { EmployeeProfileTabComponent } from './employee-profile-tab.component';
import { EmployeeSafetyTabComponent } from './employee-safety-tab.component';
import { EmployeeStatusTagComponent } from './employee-status-tag.component';
import { EmployeeTransferComponent } from './employee-transfer.component';
import { FrontierProfileCardComponent } from '../frontier-compliance/frontier-profile-card.component';
import { EntityDossierComponent } from '../../dms/dossier/entity-dossier.component';

/**
 * Employee 360 file at `/hr/employees/:id`. The page loads the employee and owns the tab (`?tab=profile|contracts|
 * attendance|safety|documents`); every tab loads its own data the first time it is opened.
 */
@Component({
  selector: 'app-employee-detail',
  styleUrl: './employee-detail.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [Employee360Store],
  imports: [
    EntityDossierComponent,
    DatePipe,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzSkeletonModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    EmployeeAttendanceTabComponent,
    EmployeeContractsComponent,
    EmployeeDocumentsComponent,
    EmployeeEditComponent,
    FrontierProfileCardComponent,
    EmployeeProfileTabComponent,
    EmployeeSafetyTabComponent,
    EmployeeStatusTagComponent,
    EmployeeTransferComponent,
  ],
  template: `
    <app-page-header [title]="employee()?.full_name ?? ('hrmEmp.title' | translate)" />
    <nz-card>
      <a nz-button nzType="link" routerLink="/hr/employees">{{ 'hrmEmp.backToList' | translate }}</a>
      @if (loading()) {
        <nz-skeleton [nzActive]="true" />
      } @else if (employee(); as e) {
        <div class="flex justify-between items-start mb-3">
          <nz-descriptions nzBordered [nzColumn]="{ xs: 1, md: 3 }" class="flex-1">
            <nz-descriptions-item [nzTitle]="'hrmSelfService.employeeNumber' | translate">{{ e.employee_number }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'hrmSelfService.workEmail' | translate">{{ e.work_email }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'hrmSelfService.hireDate' | translate">{{ e.hire_date | date: 'mediumDate' }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'hrmSelfService.employmentStatus' | translate">
              <app-employee-status-tag [value]="e.employment_status" />
            </nz-descriptions-item>
          </nz-descriptions>
          @if (canWrite()) {
            <app-employee-transfer class="ml-3" [employeeId]="e.id" (transferred)="load()" />
            <app-employee-edit class="ml-3" [employee]="e" (saved)="load()" (archived)="backToList()" />
          }
        </div>
        <nz-tabs [nzSelectedIndex]="tabIndex()" (nzSelectedIndexChange)="selectTab($event)">
          <nz-tab [nzTitle]="'HCM360.TAB_PROFILE' | translate">
            <ng-template nz-tab>
              <app-employee-profile-tab [employee]="e" [canWrite]="canWrite()" (changed)="load()" />
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'HCM360.TAB_CONTRACTS' | translate">
            <ng-template nz-tab>
              <app-employee-contracts [employeeId]="e.id" />
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'HCM360.TAB_ATTENDANCE' | translate">
            <ng-template nz-tab>
              <app-employee-attendance-tab [employee]="e" />
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'HCM360.TAB_SAFETY' | translate">
            <ng-template nz-tab>
              <app-employee-safety-tab [employee]="e" />
            </ng-template>
          </nz-tab>
          <nz-tab [nzTitle]="'HCM360.TAB_DOCUMENTS' | translate">
            <ng-template nz-tab>
              <app-employee-documents [employeeId]="e.id" />
            </ng-template>
          </nz-tab>
          @if (canViewFrontier()) {
            <nz-tab [nzTitle]="'xborder.profile.tab' | translate">
              <app-frontier-profile-card [employeeId]="e.id" [canWrite]="canWritePayroll()" />
            </nz-tab>
          }
          <nz-tab [nzTitle]="'dmsDossier.tab' | translate">
            <ng-template nz-tab>
              <app-entity-dossier entityType="employee" [entityId]="e.id" />
            </ng-template>
          </nz-tab>
        </nz-tabs>
      }
    </nz-card>
  `,
})
export class EmployeeDetailComponent {
  private readonly route = inject(ActivatedRoute);
  protected readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    initialValue: '',
  });
  /** The open tab, from the query string so that a link can open the file on a given tab. */
  protected readonly tab = toSignal(this.route.queryParamMap.pipe(map((params) => parseTab(params.get('tab')))), {
    initialValue: 'profile' as Employee360Tab,
  });

  private readonly router = inject(Router);
  private readonly api = inject(HrApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly permissions = inject(PermissionsService);
  private readonly store = inject(Employee360Store);

  protected readonly employee = signal<EmployeeResource | null>(null);
  protected readonly loading = signal(true);
  protected readonly canWrite = computed(() => this.permissions.canWrite('hr'));
  protected readonly canViewFrontier = computed(() => this.permissions.canRead('payroll'));
  protected readonly canWritePayroll = computed(() => this.permissions.canWrite('payroll'));
  protected readonly tabIndex = computed(() => EMPLOYEE_360_TABS.indexOf(this.tab()));

  constructor() {
    effect(() => {
      const id = this.id();

      if (id) {
        // The tabs keep their sections in the store; another employee starts from nothing.
        untracked(() => {
          if (this.store.employeeId() !== id) {
            this.store.reset(id);
          }

          this.load();
        });
      }
    });
  }

  protected selectTab(index: number): void {
    const tab = EMPLOYEE_360_TABS[index] ?? 'profile';

    if (tab !== this.tab()) {
      void this.router.navigate([], { relativeTo: this.route, queryParams: { tab }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }

  protected backToList(): void {
    void this.router.navigate(['/hr/employees']);
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getEmployee(this.id()).subscribe({
      next: (res) => {
        this.employee.set(res.data);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        reportHttpError(err, this.message, this.i18n);
        this.loading.set(false);
      },
    });
  }
}
