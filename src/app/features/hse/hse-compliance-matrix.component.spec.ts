import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { InventoryApiService } from '../../core/api/inventory-api.service';
import { icons } from '../../icons-provider';
import { HseApiService } from './hse-api.service';
import { HseComplianceMatrixComponent } from './hse-compliance-matrix.component';
import { MatrixKpis, MatrixMeta, MatrixRow } from './hse.models';
import { HseStore } from './hse.store';

/** The protected handlers the template binds to. */
interface Internals {
  filterStatus(status: string | null): void;
  filterJurisdiction(jurisdiction: string | null): void;
  issuePpe(row: MatrixRow): void;
  medicalTip(row: MatrixRow): string;
}

const kpis: MatrixKpis = {
  overall_compliance_percent: 67,
  hard_blocked_workers: 1,
  expiring_in_30_days: 3,
  open_near_miss_and_capas: 2,
};

const meta: MatrixMeta = { total: 2, per_page: 25, current_page: 1, last_page: 1, kpis };

const blockedRow: MatrixRow = {
  employee_id: 'e1',
  employee_name: 'Carla Rossi',
  department_id: null,
  trainings: { forklift_patentino_muletto: { light: 'RED', expires_at: null, missing: true } },
  medical: {
    light: 'RED',
    fitness_outcome: 'temporarily_unfit_inidoneo_temporaneo',
    restrictions_summary: 'No night work',
    next_visit_due_date: '2027-05-01',
  },
  ppe: { helmet_en397: { light: 'YELLOW', replacement_due_at: '2027-02-01', missing: false } },
  overall: 'RED',
  is_hard_blocked: true,
};

const clearRow: MatrixRow = {
  employee_id: 'e2',
  employee_name: 'Marco Verdi',
  department_id: null,
  trainings: {
    forklift_patentino_muletto: { light: 'GREEN', expires_at: '2028-01-01', missing: false },
  },
  medical: {
    light: 'GREEN',
    fitness_outcome: null,
    restrictions_summary: null,
    next_visit_due_date: null,
  },
  ppe: { helmet_en397: { light: 'GREEN', replacement_due_at: '2029-01-01', missing: false } },
  overall: 'GREEN',
  is_hard_blocked: false,
};

const matrix = (rows: MatrixRow[]) => of({ success: true, message: '', data: rows, meta });

describe('HseComplianceMatrixComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = { complianceMatrix: vi.fn(() => matrix([blockedRow, clearRow])) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HseApiService, useValue: api },
        {
          provide: InventoryApiService,
          useValue: {
            getWarehouses: vi.fn(() => of({ data: [] })),
            getProducts: vi.fn(() => of({ data: [] })),
            getStockLevels: vi.fn(() => of({ data: [] })),
          },
        },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideRouter([]),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HseComplianceMatrixComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, internals: fixture.componentInstance as unknown as Internals };
  }

  const text = (fixture: { nativeElement: HTMLElement }): string => fixture.nativeElement.textContent ?? '';

  it('shows the KPI cards, the employees and one tag per requirement, all texts being translation keys', async () => {
    const { fixture } = await render();
    const content = text(fixture);
    const el = fixture.nativeElement as HTMLElement;

    expect(api['complianceMatrix']).toHaveBeenCalledTimes(1);
    expect(content).toContain('HSE.MATRIX_TITLE');
    expect(content).toContain('HSE.KPI_COMPLIANCE');
    expect(content).toContain('HSE.KPI_BLOCKED');
    expect(el.querySelector('[data-testid="kpi-blocked"]')?.textContent).toContain('1');
    expect(content).toContain('67');
    expect(content).toContain('Carla Rossi');
    expect(content).toContain('Marco Verdi');
    expect(content).toContain('HSE.CERT_FORKLIFT');
    expect(content).toContain('helmet_en397');
    expect(el.querySelector('[data-testid="overall-e1"]')?.textContent).toContain('HSE.LIGHT_RED');
    expect(el.querySelector('[data-testid="overall-e2"]')?.textContent).toContain('HSE.LIGHT_GREEN');
    expect(content).toContain('HSE.ACTION_ISSUE_PPE');
  });

  it('shows the placeholder columns when no requirement applies', async () => {
    api['complianceMatrix'].mockReturnValue(matrix([]));

    const { fixture } = await render();

    expect(fixture.nativeElement.querySelector('[data-testid^="row-"]')).toBeNull();
    expect(text(fixture)).toContain('HSE.NO_REQUIREMENTS');
  });

  it('shows the spinner while the matrix loads', async () => {
    const pending = new Subject<unknown>();
    api['complianceMatrix'].mockReturnValue(pending);

    const fixture = TestBed.createComponent(HseComplianceMatrixComponent);
    fixture.detectChanges();

    expect(TestBed.inject(HseStore).loading()).toBe(true);
    expect(fixture.nativeElement.querySelector('.ant-spin-spinning')).not.toBeNull();
  });

  it('reports a failed load with a translated message and stops loading', async () => {
    api['complianceMatrix'].mockReturnValue(throwError(() => new Error('down')));

    await render();

    expect(messageSpy.error).toHaveBeenCalledWith('HSE.LOAD_ERROR');
    expect(TestBed.inject(HseStore).loading()).toBe(false);
  });

  it('reloads with the status and jurisdiction filters and goes back to the first page', async () => {
    const { internals } = await render();
    TestBed.inject(HseStore).setPage(3);

    internals.filterStatus('RED');
    expect(api['complianceMatrix']).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'RED', page: 1 }),
    );

    internals.filterJurisdiction('CH');
    expect(api['complianceMatrix']).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'RED', jurisdiction: 'CH' }),
    );

    internals.filterStatus(null);
    expect(api['complianceMatrix']).toHaveBeenLastCalledWith(expect.objectContaining({ status: null }));
  });

  it('tells the judgment and its prescriptions in the medical tooltip, never a diagnosis', async () => {
    const { internals } = await render();

    expect(internals.medicalTip(clearRow)).toBe('HSE.MISSING');
    expect(internals.medicalTip(blockedRow)).toBe(
      'HSE.FITNESS_TEMPORARILY_UNFIT · No night work · HSE.EXPIRES_ON',
    );
    expect(
      internals.medicalTip({
        ...blockedRow,
        medical: { ...blockedRow.medical, restrictions_summary: null, next_visit_due_date: null },
      }),
    ).toBe('HSE.FITNESS_TEMPORARILY_UNFIT');
  });

  it('opens the PPE drawer for the chosen employee', async () => {
    const { fixture, internals } = await render();

    expect(fixture.nativeElement.querySelector('app-hse-ppe-drawer')).toBeNull();

    internals.issuePpe(blockedRow);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-hse-ppe-drawer')).not.toBeNull();
    expect(document.body.textContent).toContain('HSE.PPE_TITLE');
    expect(document.body.textContent).toContain('Carla Rossi');
  });
});
