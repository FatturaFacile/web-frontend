import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { EmploymentContractResource, I18nService, NoticePeriodBasis, NoticePeriodUnit } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ExpiryTagComponent } from './expiry-tag.component';

const UNIT_KEYS: Readonly<Record<NoticePeriodUnit, string>> = {
  months: 'HCM360.UNIT_MONTHS',
  weeks: 'HCM360.UNIT_WEEKS',
  days: 'HCM360.UNIT_DAYS',
};

const BASIS_KEYS: Readonly<Record<NoticePeriodBasis, string>> = {
  co_335c: 'HCM_MD.NOTICE_BASIS_CO_335C',
  ccnl: 'HCM_MD.NOTICE_BASIS_CCNL',
  contract: 'HCM360.BASIS_CONTRACT',
  other: 'HCM360.BASIS_OTHER',
};

/** Translation key of a notice period unit (`months`, `weeks`, `days`). */
export function noticeUnitKey(unit: NoticePeriodUnit): string {
  return UNIT_KEYS[unit];
}

/** Translation key of the legal basis of the notice period. */
export function noticeBasisKey(basis: NoticePeriodBasis): string {
  return BASIS_KEYS[basis];
}

/** Active contract at a glance: dates with expiry tags, notice periods, installments and the salary components. */
@Component({
  selector: 'app-employee-contract-summary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzAlertModule, NzDescriptionsModule, NzTableModule, ExpiryTagComponent, TranslatePipe],
  template: `
    @if (contract(); as c) {
      <h4 class="mb-2">{{ 'HCM360.ACTIVE_CONTRACT' | translate }}: {{ c.contract_number }}</h4>
      <nz-descriptions nzBordered nzSize="small" [nzColumn]="{ xs: 1, md: 3 }" data-testid="contract-summary">
        <nz-descriptions-item [nzTitle]="'hrmEmp.jobTitle' | translate">{{ c.job_title }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'hrmCommon.from' | translate">{{ c.start_date | date: 'mediumDate' }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'hrmCommon.to' | translate">
          @if (c.end_date) {
            {{ c.end_date | date: 'mediumDate' }}
            <app-expiry-tag data-testid="contract-end-tag" [date]="c.end_date" />
          } @else {
            {{ 'HCM360.OPEN_ENDED' | translate }}
          }
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'hrmEmp.probationEnd' | translate">
          @if (c.probation_end_date) {
            {{ c.probation_end_date | date: 'mediumDate' }}
            <app-expiry-tag data-testid="probation-end-tag" [date]="c.probation_end_date" />
          }
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'hrmEmp.baseAnnualSalary' | translate">{{ c.base_annual_salary }} {{ c.currency }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM_MD.INSTALLMENTS_PER_YEAR' | translate"><span data-testid="installments">{{ c.installments_per_year ?? 12 }}</span></nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM_MD.NOTICE_PERIOD' | translate"><span data-testid="notice-general">{{ notice().general }}</span></nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.NOTICE_EMPLOYER' | translate">{{ notice().employer }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.NOTICE_EMPLOYEE' | translate">{{ notice().employee }}</nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM360.NOTICE_BASIS' | translate">
          @if (c.notice_period_basis; as basis) {
            {{ basisKey(basis) | translate }}
          }
        </nz-descriptions-item>
        <nz-descriptions-item [nzTitle]="'HCM_MD.NOTICE_END' | translate">
          @if (c.notice_end_date) {
            {{ c.notice_end_date | date: 'mediumDate' }}
          }
        </nz-descriptions-item>
      </nz-descriptions>

      <h4 class="mt-3 mb-2">{{ 'hrmEmp.salaryComponents' | translate }}</h4>
      <nz-table #table [nzData]="c.salary_components ?? []" [nzShowPagination]="false" nzSize="small" [nzNoResult]="'hrmCommon.empty' | translate">
        <thead>
          <tr>
            <th>{{ 'hrmEmp.wageTypeCode' | translate }}</th>
            <th>{{ 'hrmCommon.description' | translate }}</th>
            <th>{{ 'hrmEmp.amount' | translate }}</th>
            <th>{{ 'hrmEmp.frequency' | translate }}</th>
            <th>{{ 'hrmCommon.from' | translate }}</th>
            <th>{{ 'hrmCommon.to' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (component of table.data; track component.id) {
            <tr data-testid="component-row">
              <td>{{ component.wage_type_code }}</td>
              <td>{{ component.description }}</td>
              <td>{{ component.amount }} {{ c.currency }}</td>
              <td>{{ 'hrmEmp.frequencyValue.' + component.frequency | translate }}</td>
              <td>{{ component.valid_from | date: 'mediumDate' }}</td>
              <td>{{ component.valid_to | date: 'mediumDate' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    } @else {
      <nz-alert nzType="info" nzShowIcon data-testid="no-active-contract" [nzMessage]="'HCM360.NO_ACTIVE_CONTRACT' | translate" />
    }
  `,
})
export class EmployeeContractSummaryComponent {
  private readonly i18n = inject(I18nService);

  /** The active contract, or null when the employee has none. */
  readonly contract = input<EmploymentContractResource | null>(null);

  protected readonly notice = computed(() => {
    const c = this.contract();

    return {
      general: this.period(c?.notice_period_value, c?.notice_period_unit),
      employer: this.period(c?.notice_period_employer_value, c?.notice_period_employer_unit),
      employee: this.period(c?.notice_period_employee_value, c?.notice_period_employee_unit),
    };
  });

  protected basisKey(basis: NoticePeriodBasis): string {
    return noticeBasisKey(basis);
  }

  /** "3 months" as text (the unit word comes from the dictionary). */
  private period(value: number | null | undefined, unit: NoticePeriodUnit | null | undefined): string {
    return value === null || value === undefined || !unit ? '' : `${value} ${this.i18n.translate(UNIT_KEYS[unit])}`;
  }
}
