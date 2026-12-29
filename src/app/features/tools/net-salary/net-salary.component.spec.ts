import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PayrollComplianceApiService } from '@core/api/payroll-compliance-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolPayrollApiService } from '@core/api/tool-payroll-api.service';
import { PermissionsService } from '@core/auth/permissions.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { NetSalaryComponent } from './net-salary.component';

const result = {
  year: 2026,
  salaries_per_year: 13,
  gross: { month: 6500, year: 84500 },
  lines: [{ code: 'ahv', rate_percent: 5.3, month: 344.5, year: 4478.5 }],
  deductions: { month: 344.5, year: 4478.5 },
  net: { month: 6155.5, year: 80021.5 },
  bvg_coordinated_salary: 58040,
  bvg_legal_monthly: 241.85,
  source: {
    tariff_code: 'A0N',
    rate_percent: 10,
    determining_income: 7041.67,
    minimum_tax_applied: true,
    manual: false,
  },
  net_eur: { month: 6000, year: 78000 },
  italy: {
    taxable_income: 65176,
    gross_irpef: 20225.68,
    deductions: 0,
    swiss_tax_credit: 8450,
    residual_irpef: 11775.68,
    surcharges: 1303.52,
    due: 13079.2,
    net_year: 53646.8,
    net_per_instalment: 4126.68,
  },
  warnings: ['tariff_church_fallback'],
};

describe('NetSalaryComponent', () => {
  let fixture: ComponentFixture<NetSalaryComponent>;
  let component: NetSalaryComponent;
  let api: {
    netSalaryTariffs: ReturnType<typeof vi.fn>;
    calculateNetSalary: ReturnType<typeof vi.fn>;
    netSalaryPdf: ReturnType<typeof vi.fn>;
  };
  let payroll: { importWithholdingTaxTariffs: ReturnType<typeof vi.fn> };
  let mayImport: boolean;

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const testId = (id: string) => element().querySelector(`[data-testid="${id}"]`);
  const create = async () => {
    fixture = TestBed.createComponent(NetSalaryComponent);
    component = fixture.componentInstance;
    await rest();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    mayImport = true;
    api = {
      netSalaryTariffs: vi.fn(() => of({ data: [{ canton: 'TI', valid_from: '2026-01-01' }] })),
      calculateNetSalary: vi.fn(() => of({ data: result })),
      netSalaryPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    payroll = { importWithholdingTaxTariffs: vi.fn(() => of({ data: { imported: 2 } })) };
    await TestBed.configureTestingModule({
      imports: [NetSalaryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolPayrollApiService, useValue: api },
        { provide: PayrollComplianceApiService, useValue: payroll },
        { provide: PermissionsService, useValue: { canWrite: () => mayImport } },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.useRealTimers());

  it('asks the API only for a complete input', async () => {
    await create();
    expect(api.calculateNetSalary).not.toHaveBeenCalled();

    component['patch']({ amount: '6500', birthYear: '1991', nbu: '1,2' });
    await rest();

    expect(api.calculateNetSalary).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 6500, nbu_rate_percent: 1.2, situation: 'resident' }),
    );
    expect(testId('net-salary-result')).not.toBeNull();
    expect(testId('net-salary-warnings')?.textContent).toContain('WARN_TARIFF_CHURCH_FALLBACK');
    expect(testId('net-italy')).not.toBeNull();
    expect(testId('net-tariffs')).toBeNull();
  });

  it('keeps cross-border workers in the border cantons and sends their fields', async () => {
    await create();
    component['patch']({ amount: '6500', birthYear: '1991', canton: 'ZH' });
    component['patch']({
      situation: 'cross_new',
      married: true,
      spouseWorks: true,
      children: 2,
      eurRate: '1.05',
      surcharge: '2',
    });
    await rest();

    expect(api.calculateNetSalary).toHaveBeenLastCalledWith(
      expect.objectContaining({
        canton: 'TI',
        spouse_works: true,
        children: 2,
        eur_per_chf: 1.05,
        italian_surcharge_percent: 2,
      }),
    );
    expect(testId('net-tariffs')?.textContent).toContain('TI');
  });

  it('does not send a wrong tax field', async () => {
    await create();
    component['patch']({
      amount: '6500',
      birthYear: '1991',
      situation: 'source',
      manualRate: '80',
    });
    await rest();

    expect(api.calculateNetSalary).not.toHaveBeenCalled();
    expect(element().querySelector('[role="alert"]')).not.toBeNull();
  });

  it('imports a tariff file and calculates again', async () => {
    await create();
    component['patch']({ amount: '6500', birthYear: '1991', situation: 'source' });
    await rest();
    const file = new File(['06'], 'tar26ti.txt');

    component['importTariff']([file]);
    await rest();

    expect(payroll.importWithholdingTaxTariffs).toHaveBeenCalledWith({ file });
    expect(api.netSalaryTariffs).toHaveBeenCalledTimes(2);
    expect(api.calculateNetSalary).toHaveBeenCalledTimes(2);
  });

  it('reports a refused file and hides the import without the payroll permission', async () => {
    payroll.importWithholdingTaxTariffs.mockReturnValue(throwError(() => new Error('422')));
    await create();
    component['patch']({ situation: 'source' });
    component['importTariff']([]);
    component['importTariff']([new File([''], 'wrong.txt')]);
    await rest();

    expect(element().textContent).toContain('TARIFFS_IMPORT_ERROR');
    expect(element().querySelector('app-file-dropzone')).not.toBeNull();

    mayImport = false;
    await create();
    component['patch']({ situation: 'source' });
    await rest();
    expect(element().querySelector('app-file-dropzone')).toBeNull();
  });

  it('prints the current input and reports a failure', async () => {
    await create();
    component['exportPdf']();
    expect(api.netSalaryPdf).not.toHaveBeenCalled();
    component['patch']({ amount: '6500', birthYear: '1991' });
    api.netSalaryPdf.mockReturnValue(throwError(() => new Error('422')));

    component['exportPdf']();
    await rest();

    expect(element().textContent).toContain('TOOLS.CALCULATION.EXPORT_ERROR');
  });

  it('restores a draft and ignores an unknown situation', async () => {
    await create();

    component['restore']({ amount: '7000', situation: 'other', children: 3 });

    expect(component['state']().amount).toBe('7000');
    expect(component['state']().situation).toBe('resident');
    expect(component['state']().children).toBe(3);
  });
});
