import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import {
  EmploymentContractResource,
  HrEmployeeApiService,
  PermissionsService,
  SignatureRequestService,
} from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { map, tap } from 'rxjs';
import { CrudTableComponent } from '../shared/crud/crud-table.component';
import { CrudConfig, CrudField, crudPage } from '../shared/crud/crud.types';
import { EmployeeContractSummaryComponent } from './employee-contract-summary.component';

type Row = { id: string } & Record<string, unknown>;

const NOTICE_UNITS = ['months', 'weeks', 'days'];
const NOTICE_BASES = ['co_335c', 'ccnl', 'contract', 'other'];

/** Notice period value and unit: the API wants both or neither (0-60 whole numbers). */
function noticePair(prefix: string, labelKey: string, unitLabelKey: string): CrudField[] {
  return [
    { key: `${prefix}_value`, labelKey, type: 'integer', nullable: true, column: false, min: 0, max: 60, requiredIf: `${prefix}_unit` },
    {
      key: `${prefix}_unit`,
      labelKey: unitLabelKey,
      type: 'select',
      nullable: true,
      column: false,
      requiredIf: `${prefix}_value`,
      options: () => NOTICE_UNITS.map((value) => ({ value, labelKey: `HCM360.UNIT_${value.toUpperCase()}` })),
    },
  ];
}

/**
 * Contract history of an employee. A new contract supersedes the active one; only the active
 * contract can be edited (descriptive data) or have its salary components changed.
 */
@Component({
  selector: 'app-employee-contracts',
  styleUrl: './employee-contracts.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ModalActionsDirective,
    NzAlertModule,
    NzDividerModule,
    NzModalModule,
    TranslatePipe,
    CrudTableComponent,
    EmployeeContractSummaryComponent,
  ],
  template: `
    <app-employee-contract-summary [contract]="activeContract()" />
    <nz-divider />
    <nz-alert nzType="info" nzShowIcon class="mb-3" [nzMessage]="'hrmEmp.supersedeHint' | translate" />
    <app-crud-table [config]="contractsConfig()" />
    <nz-modal appModalActions
      [nzVisible]="componentsOf() !== null"
      [nzTitle]="'hrmEmp.salaryComponents' | translate"
      [nzWidth]="720"
      [nzFooter]="null"
      (nzOnCancel)="componentsOf.set(null)"
    >
      <ng-container *nzModalContent>
        @if (componentsConfig(); as config) {
          <app-crud-table [config]="config" />
        }
      </ng-container>
    </nz-modal>
  `,
})
export class EmployeeContractsComponent {
  readonly employeeId = input.required<string>();

  private readonly api = inject(HrEmployeeApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly signatures = inject(SignatureRequestService);

  protected readonly componentsOf = signal<EmploymentContractResource | null>(null);
  /** The active contract the summary shows (dates with expiry tags, notice periods, salary components). */
  protected readonly activeContract = signal<EmploymentContractResource | null>(null);
  private readonly canWrite = computed(() => this.permissions.canWrite('hr'));

  constructor() {
    effect(() => {
      this.employeeId();
      untracked(() => this.loadSummary());
    });
  }

  private loadSummary(): void {
    this.api.getContracts(this.employeeId(), { per_page: 50 }).subscribe({
      next: (res) => {
        const contracts = Array.isArray(res.data) ? res.data : [];

        this.activeContract.set(contracts.find((contract) => contract.is_active) ?? null);
      },
      error: () => this.activeContract.set(null),
    });
  }

  protected readonly contractsConfig = computed<CrudConfig<Row>>(() => {
    const employeeId = this.employeeId();
    return {
      titleKey: 'hrmEmp.contracts',
      canWrite: this.canWrite(),
      gridList: (query) => crudPage(this.api.getContracts(employeeId, query)),
      create: (payload) => this.api.createContract(employeeId, payload as never).pipe(tap(() => this.loadSummary())),
      update: (id, payload) => this.api.updateContract(id, payload as never).pipe(tap(() => this.loadSummary())),
      isReadonly: (row) => row['is_active'] !== true,
      rowActions: [
        { labelKey: 'hrmEmp.salaryComponents', run: (row) => this.componentsOf.set(row as never) },
        { labelKey: 'signatures.action.sendForSignature', run: (row) => this.sendForSignature(row) },
      ],
      fields: [
        { key: 'contract_number', labelKey: 'hrmEmp.contractNumber', type: 'text', createOnly: true, maxLength: 60 },
        {
          key: 'contract_type',
          labelKey: 'hrmCommon.type',
          type: 'select',
          required: true,
          createOnly: true,
          defaultValue: 'permanent',
          options: () =>
            ['permanent', 'fixed_term', 'apprenticeship', 'contractor', 'internship', 'seasonal'].map((value) => ({
              value,
              labelKey: `hrmEmp.contractType.${value}`,
            })),
        },
        { key: 'job_title', labelKey: 'hrmEmp.jobTitle', type: 'text', required: true, maxLength: 150 },
        { key: 'start_date', labelKey: 'hrmCommon.from', type: 'date', required: true, createOnly: true },
        { key: 'end_date', labelKey: 'hrmCommon.to', type: 'date', nullable: true, notBefore: 'start_date' },
        { key: 'probation_end_date', labelKey: 'hrmEmp.probationEnd', type: 'date', nullable: true, column: false, notBefore: 'start_date' },
        { key: 'weekly_hours', labelKey: 'hrmEmp.weeklyHours', type: 'decimal', required: true, createOnly: true, positive: true, max: 80 },
        {
          key: 'base_annual_salary',
          labelKey: 'hrmEmp.baseAnnualSalary',
          type: 'decimal',
          required: true,
          createOnly: true,
        },
        { key: 'currency', labelKey: 'hrmEmp.currency', type: 'text', createOnly: true, minLength: 3, maxLength: 3, defaultValue: 'CHF' },
        ...noticePair('notice_period', 'HCM_MD.NOTICE_PERIOD', 'HCM360.NOTICE_UNIT'),
        ...noticePair('notice_period_employer', 'HCM360.NOTICE_EMPLOYER', 'HCM360.NOTICE_EMPLOYER_UNIT'),
        ...noticePair('notice_period_employee', 'HCM360.NOTICE_EMPLOYEE', 'HCM360.NOTICE_EMPLOYEE_UNIT'),
        {
          key: 'notice_period_basis',
          labelKey: 'HCM360.NOTICE_BASIS',
          type: 'select',
          nullable: true,
          column: false,
          options: () =>
            NOTICE_BASES.map((value) => ({
              value,
              labelKey: value === 'co_335c' ? 'HCM_MD.NOTICE_BASIS_CO_335C' : value === 'ccnl' ? 'HCM_MD.NOTICE_BASIS_CCNL' : `HCM360.BASIS_${value.toUpperCase()}`,
            })),
        },
        {
          key: 'installments_per_year',
          labelKey: 'HCM_MD.INSTALLMENTS_PER_YEAR',
          type: 'select',
          defaultValue: '12',
          column: false,
          options: () => ['12', '13', '14', '15'].map((value) => ({ value, label: value })),
        },
        { key: 'notice_end_date', labelKey: 'HCM_MD.NOTICE_END', type: 'date', noForm: true, column: false },
        { key: 'notes', labelKey: 'hrmCommon.notes', type: 'textarea', nullable: true, column: false, maxLength: 5000 },
        { key: 'status', labelKey: 'hrmCommon.statusCol', type: 'text', noForm: true },
      ],
    };
  });

  protected readonly componentsConfig = computed<CrudConfig<Row> | null>(() => {
    const contract = this.componentsOf();
    if (!contract) {
      return null;
    }
    const employeeId = this.employeeId();
    return {
      titleKey: 'hrmEmp.salaryComponents',
      canWrite: this.canWrite() && contract.is_active,
      list: () =>
        this.api.getContracts(employeeId).pipe(
          map((res) => (res.data.find((c) => c.id === contract.id)?.salary_components ?? []) as unknown as Row[]),
        ),
      create: (payload) => this.api.addSalaryComponent(contract.id, payload as never),
      update: (id, payload) => this.api.updateSalaryComponent(id, payload as never),
      remove: (id) => this.api.deleteSalaryComponent(id),
      fields: [
        { key: 'wage_type_code', labelKey: 'hrmEmp.wageTypeCode', type: 'text', required: true, maxLength: 20 },
        { key: 'description', labelKey: 'hrmCommon.description', type: 'text', required: true, maxLength: 150 },
        { key: 'amount', labelKey: 'hrmEmp.amount', type: 'decimal', required: true },
        {
          key: 'frequency',
          labelKey: 'hrmEmp.frequency',
          type: 'select',
          defaultValue: 'monthly',
          options: () => ['monthly', 'annual'].map((value) => ({ value, labelKey: `hrmEmp.frequencyValue.${value}` })),
        },
        { key: 'valid_from', labelKey: 'hrmCommon.from', type: 'date' },
        { key: 'valid_to', labelKey: 'hrmCommon.to', type: 'date', nullable: true, notBefore: 'valid_from' },
      ],
    };
  });

  /** Opens the signature wizard for a contract; employment contracts need a qualified signature by default. */
  private sendForSignature(row: Row): void {
    const number = row['contract_number'];
    this.signatures.open({
      signableType: 'employment_contract',
      signableId: row.id,
      label: typeof number === 'string' ? number : null,
      amount: null,
      currency: null,
    });
  }
}
