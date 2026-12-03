import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '@env';
import { PermissionsService, SignatureRequestService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrudConfig, CrudField } from '../shared/crud/crud.types';
import { EmployeeContractsComponent } from './employee-contracts.component';
import { answerRequests, provideKeyTranslations } from './employee-360.testing';

const API = environment.apiBaseUrl;

const contracts = {
  data: [
    { id: 'c2', contract_number: 'C-2', job_title: 'Accountant', start_date: '2026-01-01', end_date: null, base_annual_salary: '84000.00', currency: 'CHF', is_active: true, installments_per_year: 13, notice_period_value: 3, notice_period_unit: 'months', salary_components: [] },
    { id: 'c1', contract_number: 'C-1', job_title: 'Junior', start_date: '2024-01-01', end_date: '2025-12-31', base_annual_salary: '60000.00', currency: 'CHF', is_active: false, installments_per_year: 12, salary_components: [] },
  ],
  meta: { total: 2, current_page: 1, last_page: 1, per_page: 50 },
};

describe('EmployeeContractsComponent notice period and installments', () => {
  let http: HttpTestingController;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        ...provideKeyTranslations(),
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        { provide: SignatureRequestService, useValue: { open: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = '')));

  async function render(): Promise<ComponentFixture<EmployeeContractsComponent>> {
    const fixture = TestBed.createComponent(EmployeeContractsComponent);

    fixture.componentRef.setInput('employeeId', 'e1');
    fixture.detectChanges();
    await settle();
    answerRequests(http, { '/hr/employees/e1/contracts': contracts });
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    answerRequests(http, { '/hr/employees/e1/contracts': contracts });

    return fixture;
  }

  const config = (fixture: ComponentFixture<EmployeeContractsComponent>): CrudConfig<{ id: string }> =>
    (fixture.componentInstance as unknown as { contractsConfig(): CrudConfig<{ id: string }> }).contractsConfig();
  const field = (fixture: ComponentFixture<EmployeeContractsComponent>, key: string): CrudField => config(fixture).fields.find((f) => f.key === key) as CrudField;

  it('summarises the active contract above the history', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="contract-summary"]')).not.toBeNull();
    expect(el.textContent).toContain('C-2');
    expect(el.querySelector('[data-testid="installments"]')?.textContent).toBe('13');
    expect(el.querySelector('[data-testid="notice-general"]')?.textContent).toContain('3 HCM360.UNIT_MONTHS');
  });

  it('asks for the value and the unit of a notice period together, for the general, employer and employee periods', async () => {
    const fixture = await render();

    for (const prefix of ['notice_period', 'notice_period_employer', 'notice_period_employee']) {
      const value = field(fixture, `${prefix}_value`);
      const unit = field(fixture, `${prefix}_unit`);

      expect(value).toMatchObject({ type: 'integer', nullable: true, min: 0, max: 60, requiredIf: `${prefix}_unit` });
      expect(unit).toMatchObject({ type: 'select', nullable: true, requiredIf: `${prefix}_value` });
      expect(unit.options?.().map((option) => option.labelKey)).toEqual(['HCM360.UNIT_MONTHS', 'HCM360.UNIT_WEEKS', 'HCM360.UNIT_DAYS']);
    }
  });

  it('offers the legal bases and the installments of 12 to 15 with 12 as the default', async () => {
    const fixture = await render();

    expect(field(fixture, 'notice_period_basis').options?.().map((option) => [option.value, option.labelKey])).toEqual([
      ['co_335c', 'HCM_MD.NOTICE_BASIS_CO_335C'],
      ['ccnl', 'HCM_MD.NOTICE_BASIS_CCNL'],
      ['contract', 'HCM360.BASIS_CONTRACT'],
      ['other', 'HCM360.BASIS_OTHER'],
    ]);
    expect(field(fixture, 'installments_per_year').options?.().map((option) => option.value)).toEqual(['12', '13', '14', '15']);
    expect(field(fixture, 'installments_per_year').defaultValue).toBe('12');
  });

  it('shows the notice end read only, never in the form', async () => {
    const fixture = await render();

    expect(field(fixture, 'notice_end_date')).toMatchObject({ noForm: true, column: false });
  });

  it('reloads the summary after a contract is created or updated', async () => {
    const fixture = await render();
    const crud = config(fixture);

    crud.create?.({ job_title: 'Controller' }).subscribe();
    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/contracts` }).flush({ data: {} });
    expect(http.match((r) => r.method === 'GET' && r.url === `${API}/hr/employees/e1/contracts`).length).toBe(1);

    crud.update?.('c2', { notice_period_value: 6, notice_period_unit: 'months' }).subscribe();
    const request = http.expectOne({ method: 'PUT', url: `${API}/hr/contracts/c2` });

    expect(request.request.body).toEqual({ notice_period_value: 6, notice_period_unit: 'months' });
    request.flush({ data: {} });
    expect(http.match((r) => r.method === 'GET' && r.url === `${API}/hr/employees/e1/contracts`).length).toBe(1);
  });

  it('says there is no active contract when only ended ones exist', async () => {
    const fixture = TestBed.createComponent(EmployeeContractsComponent);

    fixture.componentRef.setInput('employeeId', 'e1');
    fixture.detectChanges();
    await settle();
    answerRequests(http, { '/hr/employees/e1/contracts': { ...contracts, data: [contracts.data[1]] } });
    await settle();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="no-active-contract"]')).not.toBeNull();
  });
});
