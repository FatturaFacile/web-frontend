import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmployeeResource, EmploymentContractResource } from '@core';
import { describe, expect, it } from 'vitest';
import { EmployeeContractSummaryComponent, noticeBasisKey, noticeUnitKey } from './employee-contract-summary.component';
import { EmployeeStatusTagComponent } from './employee-status-tag.component';
import { EmployeeStatusTimelineComponent } from './employee-status-timeline.component';
import { provideKeyTranslations } from './employee-360.testing';
import { ExpiryTagComponent } from './expiry-tag.component';
import { SectionStateComponent } from './section-state.component';

async function render<T>(component: Type<T>, inputs: Record<string, unknown>): Promise<HTMLElement> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [...provideKeyTranslations()] });

  const fixture = TestBed.createComponent(component);

  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return fixture.nativeElement as HTMLElement;
}

function dayOffset(days: number): string {
  const date = new Date();

  date.setDate(date.getDate() + days);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

describe('ExpiryTagComponent', () => {
  it('shows the days left with the colour of the alert', async () => {
    const el = await render(ExpiryTagComponent, { date: dayOffset(20) });
    const tag = el.querySelector('nz-tag') as HTMLElement;

    expect(tag.textContent).toContain('HCM360.DAYS_LEFT|days=20');
    expect(tag.className).toContain('orange');
  });

  it('turns red once the date passed', async () => {
    const el = await render(ExpiryTagComponent, { date: dayOffset(-3) });
    const tag = el.querySelector('nz-tag') as HTMLElement;

    expect(tag.textContent).toContain('HCM360.EXPIRED_DAYS_AGO|days=3');
    expect(tag.className).toContain('red');
  });

  it('says there is no expiry without a date', async () => {
    const el = await render(ExpiryTagComponent, { date: null });

    expect(el.textContent).toContain('HCM360.NO_EXPIRY');
  });
});

describe('EmployeeStatusTagComponent', () => {
  it('translates the suspended and parental leave statuses', async () => {
    expect((await render(EmployeeStatusTagComponent, { value: 'suspended' })).textContent).toContain('HCM_MD.STATUS_SUSPENDED');
    expect((await render(EmployeeStatusTagComponent, { value: 'parental_leave' })).textContent).toContain('HCM_MD.STATUS_PARENTAL_LEAVE');
  });

  it('leaves every other status to the generic HR tag', async () => {
    const el = await render(EmployeeStatusTagComponent, { value: 'active' });

    expect(el.querySelector('app-hr-status-tag')).not.toBeNull();
    expect(el.querySelector('[data-testid="period-status-tag"]')).toBeNull();
  });
});

describe('SectionStateComponent', () => {
  it('shows the reason instead of the content when the section could not be read', async () => {
    for (const [error, key] of [
      ['forbidden', 'HCM360.NOT_AVAILABLE'],
      ['missing', 'HCM360.SECTION_MISSING'],
      ['failed', 'HCM360.LOAD_ERROR'],
    ] as const) {
      const el = await render(SectionStateComponent, { error });

      expect(el.querySelector('[data-testid="section-error"]')?.textContent).toContain(key);
    }
  });

  it('wraps the content in a spinner while it loads', async () => {
    const el = await render(SectionStateComponent, { loading: true });

    expect(el.querySelector('nz-spin')).not.toBeNull();
    expect(el.querySelector('[data-testid="section-error"]')).toBeNull();
  });
});

describe('EmployeeStatusTimelineComponent', () => {
  it('lists hire, probation end and the open suspension with its end and reason', async () => {
    const employee = {
      hire_date: '2024-01-15',
      probation_end_date: '2024-04-15',
      employment_status: 'suspended',
      status_period: { started_on: '2026-11-02', ends_on: '2026-11-30', reason: 'Investigation', previous_status: 'active' },
    } as EmployeeResource;
    const el = await render(EmployeeStatusTimelineComponent, { employee });
    const labels = [...el.querySelectorAll('[data-testid="timeline-label"]')].map((node) => node.textContent?.trim());

    expect(labels).toEqual(['HCM360.TL_HIRED', 'HCM360.TL_PROBATION_END', 'HCM_MD.STATUS_SUSPENDED']);
    expect(el.querySelector('[data-testid="timeline-period"]')?.textContent).toContain('HCM360.PERIOD_UNTIL');
    expect(el.textContent).toContain('Investigation');
  });

  it('says a period without an end date is open-ended', async () => {
    const employee = {
      hire_date: '2024-01-15',
      employment_status: 'parental_leave',
      status_period: { started_on: '2026-10-01', ends_on: null, reason: null, previous_status: 'active' },
    } as EmployeeResource;
    const el = await render(EmployeeStatusTimelineComponent, { employee });

    expect(el.querySelector('[data-testid="timeline-period"]')?.textContent).toContain('HCM360.PERIOD_OPEN_ENDED');
  });
});

describe('EmployeeContractSummaryComponent', () => {
  const contract = {
    id: 'c1',
    contract_number: 'C-2026-1',
    job_title: 'Accountant',
    start_date: '2026-01-01',
    end_date: dayOffset(25),
    probation_end_date: dayOffset(5),
    base_annual_salary: '84000.00',
    currency: 'CHF',
    installments_per_year: 13,
    notice_period_value: 3,
    notice_period_unit: 'months',
    notice_period_employer_value: 6,
    notice_period_employer_unit: 'months',
    notice_period_basis: 'co_335c',
    notice_end_date: '2027-02-28',
    salary_components: [
      { id: 's1', wage_type_code: 'BONUS', description: 'Bonus', amount: '500.00', frequency: 'monthly', valid_from: '2026-01-01', valid_to: null },
    ],
  } as unknown as EmploymentContractResource;

  it('shows notice periods, installments, expiry tags and the salary components', async () => {
    const el = await render(EmployeeContractSummaryComponent, { contract });

    expect(el.querySelector('[data-testid="installments"]')?.textContent).toBe('13');
    expect(el.querySelector('[data-testid="notice-general"]')?.textContent).toContain('3 HCM360.UNIT_MONTHS');
    expect(el.textContent).toContain('6 HCM360.UNIT_MONTHS');
    expect(el.textContent).toContain('HCM_MD.NOTICE_BASIS_CO_335C');
    expect(el.querySelector('[data-testid="contract-end-tag"]')?.textContent).toContain('HCM360.DAYS_LEFT');
    expect(el.querySelector('[data-testid="probation-end-tag"]')?.textContent).toContain('HCM360.DAYS_LEFT|days=5');
    expect(el.querySelectorAll('[data-testid="component-row"]')).toHaveLength(1);
    expect(el.textContent).toContain('500.00 CHF');
  });

  it('defaults the installments to twelve and shows an open-ended contract', async () => {
    const el = await render(EmployeeContractSummaryComponent, {
      contract: { ...contract, end_date: null, installments_per_year: null, salary_components: [] },
    });

    expect(el.querySelector('[data-testid="installments"]')?.textContent).toBe('12');
    expect(el.textContent).toContain('HCM360.OPEN_ENDED');
    expect(el.querySelector('[data-testid="contract-end-tag"]')).toBeNull();
  });

  it('says there is no active contract', async () => {
    const el = await render(EmployeeContractSummaryComponent, { contract: null });

    expect(el.querySelector('[data-testid="no-active-contract"]')?.textContent).toContain('HCM360.NO_ACTIVE_CONTRACT');
  });

  it('maps units and bases to dictionary keys', () => {
    expect(noticeUnitKey('weeks')).toBe('HCM360.UNIT_WEEKS');
    expect(noticeBasisKey('ccnl')).toBe('HCM_MD.NOTICE_BASIS_CCNL');
    expect(noticeBasisKey('other')).toBe('HCM360.BASIS_OTHER');
  });
});
