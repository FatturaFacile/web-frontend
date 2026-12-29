import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollApiService } from '@core/api/payroll-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolPayrollApiService } from '@core/api/tool-payroll-api.service';
import { PermissionsService } from '@core/auth/permissions.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { EmployerCostComponent } from './employer-cost.component';

const result = {
  year: 2026,
  salaries_per_year: 13,
  gross: { month: 6500, year: 84500 },
  lines: [{ code: 'fak', rate_percent: 1.6, month: 104, year: 1352 }],
  contributions: { month: 104, year: 1352 },
  total: { month: 6604, year: 85852 },
  average_month: 7154.33,
  surcharge_percent: 1.6,
  bvg_coordinated_salary: 58040,
  bvg_legal_monthly: 241.85,
  employee_net: { month: 5764.15, year: 75176 },
  warnings: ['bu_rate_missing'],
};

describe('EmployerCostComponent', () => {
  let fixture: ComponentFixture<EmployerCostComponent>;
  let component: EmployerCostComponent;
  let api: {
    calculateEmployerCost: ReturnType<typeof vi.fn>;
    employerCostPdf: ReturnType<typeof vi.fn>;
  };
  let payroll: { getSettings: ReturnType<typeof vi.fn> };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const testId = (id: string) => element().querySelector(`[data-testid="${id}"]`);

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      calculateEmployerCost: vi.fn(() => of({ data: result })),
      employerCostPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    payroll = {
      getSettings: vi.fn(() =>
        of({
          data: { bu_employer_rate_percent: '0.1700', fak_employer_rate_percent: '1.6000' },
        }),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [EmployerCostComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolPayrollApiService, useValue: api },
        { provide: PayrollApiService, useValue: payroll },
        { provide: PermissionsService, useValue: { canRead: () => true } },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EmployerCostComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => vi.useRealTimers());

  it('calculates a complete input', async () => {
    expect(api.calculateEmployerCost).not.toHaveBeenCalled();

    component['patch']({ amount: '6500', birthYear: '1991', fak: '1,6' });
    await rest();

    expect(api.calculateEmployerCost).toHaveBeenCalledWith(
      expect.objectContaining({ fak_rate_percent: 1.6, bu_rate_percent: null }),
    );
    expect(testId('employer-cost-result')).not.toBeNull();
    expect(testId('employer-cost-warnings')?.textContent).toContain('WARN_BU_RATE_MISSING');
  });

  it('does not send a wrong rate', async () => {
    component['patch']({ amount: '6500', birthYear: '1991', administration: '9' });
    await rest();

    expect(api.calculateEmployerCost).not.toHaveBeenCalled();
    expect(element().querySelector('[role="alert"]')).not.toBeNull();
  });

  it('takes over the rates of the payroll settings', async () => {
    component['useCompanyRates']();

    expect(payroll.getSettings).toHaveBeenCalledWith('swiss');
    expect(component['state']().bu).toBe('0.17');
    expect(component['state']().fak).toBe('1.6');
    expect(component['state']().ktg).toBe('');
    expect(component['ratesMessage']()).toBeNull();
  });

  it('says when there are no rates or the settings cannot be read', () => {
    payroll.getSettings.mockReturnValue(of({ data: null }));
    component['useCompanyRates']();
    expect(component['ratesMessage']()).toBe('TOOLS.PAYROLL.COMPANY_RATES_MISSING');

    payroll.getSettings.mockReturnValue(throwError(() => new Error('403')));
    component['useCompanyRates']();
    expect(component['ratesMessage']()).toBe('TOOLS.PAYROLL.COMPANY_RATES_FAILED');
  });

  it('prints and restores', async () => {
    component['exportPdf']();
    expect(api.employerCostPdf).not.toHaveBeenCalled();
    component['restore']({ amount: '6500', birthYear: '1991', bu: '0.5' });
    api.employerCostPdf.mockReturnValue(throwError(() => new Error('422')));

    component['exportPdf']();
    await rest();

    expect(component['state']().bu).toBe('0.5');
    expect(element().textContent).toContain('TOOLS.CALCULATION.EXPORT_ERROR');
  });
});
