import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../icons-provider';
import { CrmApiService, I18nService, NuRecord, NutritionApiService } from '@core';
import { NutritionPatientDetailComponent } from './nutrition-patient-detail.component';
import {
  CATALOGS,
  carePackage,
  paged,
  patientRecord,
  translateSpy,
  wrap,
} from './nutrition.testing';

describe('NutritionPatientDetailComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<NutritionPatientDetailComponent>;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    root().querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  async function render(record: NuRecord = patientRecord()): Promise<void> {
    api['getRecord'].mockReturnValue(wrap(record));
    TestBed.configureTestingModule({
      imports: [NutritionPatientDetailComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: NutritionApiService, useValue: api },
        {
          provide: CrmApiService,
          useValue: { getContacts: vi.fn().mockReturnValue(of({ data: [] })) },
        },
        { provide: I18nService, useValue: translateSpy() },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: record.id })),
            snapshot: { paramMap: convertToParamMap({ id: record.id }) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NutritionPatientDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      getDictionary: vi.fn().mockReturnValue(wrap({ locale: 'en', texts: {}, catalogs: CATALOGS })),
      getRecord: vi.fn(),
      saveRecord: vi.fn(),
      archiveRecord: vi.fn(),
      // First tab (anthropometry and BIA lab).
      listMeasurements: vi.fn().mockReturnValue(paged([])),
      listPackages: vi.fn().mockReturnValue(wrap([carePackage()])),
      getTrend: vi.fn().mockReturnValue(wrap({ points: [] })),
      compare: vi.fn().mockReturnValue(wrap({ current: null, previous: null, metrics: {} })),
      // Quick invoice.
      listDocuments: vi.fn().mockReturnValue(wrap([])),
      getBillingProfile: vi.fn().mockReturnValue(wrap({ id: 'bp', jurisdiction: 'IT' })),
      previewBilling: vi.fn().mockReturnValue(of({ success: true, message: 'ok', data: null })),
    };
  });

  it('loads the record of the route and shows the demographics, category, consent and Sistema TS status', async () => {
    await render();

    expect(api['getRecord']).toHaveBeenCalledWith('r-1');
    expect(text('[data-test="patient-header"] h2')).toBe('Giulia Verdi');
    expect(text('[data-test="category-tag"]')).toBe(
      'NUTRITION.V.PRACTITIONER_CATEGORY.biologist_nutritionist',
    );
    expect(text('[data-test="consent-tag"]')).toBe('NUTRITION.STATE.consentGiven');
    expect(text('[data-test="sistema-ts-tag"]')).toBe('NUTRITION.STATE.sistemaTsActive');
    expect(text('[data-test="allergies"]')).toContain('nuts');
    expect(text('[data-test="patient-header"]')).toContain('168 cm');
  });

  it('shows the missing consent and the opposition to the Sistema TS', async () => {
    await render(patientRecord({ informed_consent_at: null, sistema_ts_opt_out: true }));

    expect(text('[data-test="consent-tag"]')).toBe('NUTRITION.STATE.consentMissing');
    expect(text('[data-test="sistema-ts-tag"]')).toBe('NUTRITION.STATE.sistemaTsOptedOut');
  });

  it('shows the active care package with its progress of used and total visits', async () => {
    await render();

    const section = root().querySelector('[data-test="active-package"]');
    expect(section?.textContent).toContain('Start package');
    expect(section?.querySelector('nz-progress')).not.toBeNull();
    expect(section?.querySelector('.ant-progress-text')?.textContent?.trim()).toBe('1 / 4');
    expect(text('[data-test="package-usage"]')).toContain('NUTRITION.PKG.usage');
  });

  it('says that there is no active package', async () => {
    await render(patientRecord({ active_package: null }));

    expect(root().querySelector('[data-test="no-package"]')).not.toBeNull();
    expect(root().querySelector('[data-test="active-package"] nz-progress')).toBeNull();
  });

  it('lists the five working tabs and opens the first one', async () => {
    await render();

    const titles = Array.from(root().querySelectorAll('.ant-tabs-tab-btn')).map((tab) =>
      tab.textContent?.trim(),
    );
    expect(titles).toEqual([
      'NUTRITION.TAB.bia',
      'NUTRITION.TAB.plans',
      'NUTRITION.TAB.diary',
      'NUTRITION.TAB.packages',
      'NUTRITION.TAB.billing',
    ]);
    expect(root().querySelector('app-nutrition-measurements')).not.toBeNull();
    expect(root().querySelector('app-nutrition-meal-plans')).toBeNull();
    expect(api['listMeasurements']).toHaveBeenCalled();
  });

  it('opens the billing preview from the one-click invoice action, reading the documents and packages first', async () => {
    await render();

    root().querySelector<HTMLButtonElement>('[data-test="generate-invoice"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(api['listDocuments']).toHaveBeenCalledWith('r-1');
    expect(document.body.querySelector('app-nutrition-invoice-builder')).not.toBeNull();
  });

  it('shows the refusal when the patient does not exist', async () => {
    api['getRecord'].mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            error: { code: 'record_not_found', detail: 'The patient record does not exist.' },
          }),
      ),
    );
    TestBed.configureTestingModule({
      imports: [NutritionPatientDetailComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: NutritionApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'missing' })),
            snapshot: { paramMap: convertToParamMap({ id: 'missing' }) },
          },
        },
      ],
    });
    fixture = TestBed.createComponent(NutritionPatientDetailComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    // The stores settle through promises the zoneless scheduler does not track: let them run.
    await new Promise<void>((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(text('[data-test="load-error"]')).toContain('The patient record does not exist.');
    expect(root().querySelector('[data-test="patient-header"]')).toBeNull();
  });
});
