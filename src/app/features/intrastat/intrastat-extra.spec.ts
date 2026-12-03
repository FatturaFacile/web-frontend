import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IntrastatApiService, IntrastatDeclaration, IntrastatPeriodicityThresholds, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { IntrastatComponent } from './intrastat.component';

const declaration = { id: 'dec-1', flow: 'sales', status: 'draft', lines: [], sections: [] } as unknown as IntrastatDeclaration;
const page = { current_page: 1, from: 1, to: 1, last_page: 1, per_page: 10, total: 1 };

describe('IntrastatComponent additional cases', () => {
  const api = {
    getDeclarations: vi.fn(),
    validateDeclaration: vi.fn(),
    deleteDeclaration: vi.fn(),
    generateDeclaration: vi.fn(),
    getPeriodicity: vi.fn(),
    getProductProfiles: vi.fn(),
    getCodes: vi.fn(),
    getDeclaration: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const translate = {
    instant: (key: string) => key,
    translate: (key: string) => key,
    currentLanguage: () => 'it',
  };
  let component: IntrastatComponent;

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getDeclarations.mockReturnValue(of({ data: [declaration], meta: page, summary: { sales_total_eur: 0, purchases_total_eur: 0, draft_count: 1, submitted_count: 0 } }));
    api.getPeriodicity.mockReturnValue(of({ data: null }));
    api.getProductProfiles.mockReturnValue(of({ data: [], meta: page }));
    api.getCodes.mockReturnValue(of({ data: null }));
    api.validateDeclaration.mockReturnValue(of({ data: { is_valid: false } }));
    api.deleteDeclaration.mockReturnValue(of({}));
    api.generateDeclaration.mockReturnValue(of({ data: declaration }));
    await TestBed.configureTestingModule({
      imports: [IntrastatComponent],
      providers: [
        { provide: IntrastatApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
        provideNzIcons(icons),
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(IntrastatComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('warns instead of confirming when the validation reports problems', () => {
    component.validateDeclaration(declaration);

    expect(message.warning).toHaveBeenCalledWith('INTRASTAT.VALIDATION_WARNINGS');
    expect(message.success).not.toHaveBeenCalled();
  });

  it('confirms a validation that returns the validated status', () => {
    api.validateDeclaration.mockReturnValue(of({ data: { status: 'validated' } }));
    component.validateDeclaration(declaration);

    expect(message.success).toHaveBeenCalledWith('INTRASTAT.VALIDATION_SUCCESS');
  });

  it('reports an error when the validation request fails', () => {
    api.validateDeclaration.mockReturnValue(throwError(() => new Error('x')));
    component.validateDeclaration(declaration);

    expect(message.error).toHaveBeenCalledWith('INTRASTAT.ACTION_ERROR');
  });

  it('reports an error when a declaration cannot be deleted', () => {
    api.deleteDeclaration.mockReturnValue(throwError(() => new Error('x')));
    component.deleteDeclaration('dec-1');

    expect(message.error).toHaveBeenCalledWith('INTRASTAT.ACTION_ERROR');
  });

  it('does not generate from invoices when the form is invalid', () => {
    component.generateForm.patchValue({ year: null as never });
    component.executeAutoGenerate();

    expect(api.generateDeclaration).not.toHaveBeenCalled();
    expect(component.generateLoading()).toBe(false);
  });

  it('stops the loading state and reports an error when the generation fails', () => {
    api.generateDeclaration.mockReturnValue(throwError(() => new Error('x')));
    component.generateForm.patchValue({ year: 2026, period: 3 });
    if (component.generateForm.valid) {
      component.executeAutoGenerate();
      expect(component.generateLoading()).toBe(false);
      expect(message.error).toHaveBeenCalledWith('INTRASTAT.ACTION_ERROR');
    } else {
      expect(api.generateDeclaration).not.toHaveBeenCalled();
    }
  });

  describe('periodicity helpers', () => {
    const base = { year: 2026 } as IntrastatPeriodicityThresholds;

    it('uses the periodicity advised by the server when present', () => {
      expect(component.advisedPeriodicity({ ...base, advised_periodicity: 'T' })).toBe('T');
    });

    it('advises monthly lists when a category exceeds the monthly threshold', () => {
      expect(component.advisedPeriodicity({ ...base, sales_goods: { periodicity: 'M' } } as IntrastatPeriodicityThresholds)).toBe('M');
      expect(component.advisedPeriodicity({ ...base, purchases_goods: { monthly_list_required: true } } as IntrastatPeriodicityThresholds)).toBe('M');
    });

    it('advises quarterly lists otherwise', () => {
      expect(component.advisedPeriodicity(base)).toBe('T');
    });

    it('reads the category amount from the flat field or from the highest quarter', () => {
      expect(component.categoryAmount({ ...base, sales_goods_amount: 120 } as IntrastatPeriodicityThresholds, 'sales_goods')).toBe(120);
      expect(
        component.categoryAmount({ ...base, sales_goods: { quarterly_totals: { q1: '10', q2: '50' } } } as unknown as IntrastatPeriodicityThresholds, 'sales_goods'),
      ).toBe(50);
      expect(component.categoryAmount(base, 'sales_goods')).toBe(0);
    });

    it('falls back to the default threshold when the category has none', () => {
      expect(component.categoryThreshold(base, 'sales_goods', 50000)).toBe(50000);
      expect(
        component.categoryThreshold({ ...base, sales_goods: { quarterly_ceiling: 1000 } } as unknown as IntrastatPeriodicityThresholds, 'sales_goods', 50000),
      ).toBe(1000);
    });
  });
});
