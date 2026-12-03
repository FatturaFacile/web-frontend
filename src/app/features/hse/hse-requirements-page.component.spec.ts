import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@core';
import { ConstructionApiService } from '../../core/api/construction-api.service';
import { HrEmployeeApiService } from '../../core/api/hr-employee-api.service';
import { ManufacturingApiService } from '../../core/api/manufacturing-api.service';
import { icons } from '../../icons-provider';
import { HseApiService } from './hse-api.service';
import { HseRequirementsPageComponent } from './hse-requirements-page.component';
import { RequirementMatrix } from './hse.models';
import { HseStore } from './hse.store';

/** The protected members the template binds to. */
interface Internals {
  form: {
    patchValue(value: Record<string, unknown>): void;
    getRawValue(): Record<string, unknown>;
    invalid: boolean;
  };
  drawerOpen: { (): boolean; set(value: boolean): void };
  hasScope(): boolean;
  open(rule?: RequirementMatrix): void;
  submit(): void;
}

const rule: RequirementMatrix = {
  id: 'r1',
  name: 'Forklift driver',
  jurisdiction: 'IT',
  job_position_id: 'p1',
  work_center_id: null,
  construction_site_id: null,
  suva_hazard_class: 'B2',
  dvr_risk_profile_code: null,
  required_training_types: [
    { type: 'forklift_patentino_muletto', validity_months: 60 },
    { type: 'first_aid_primo_soccorso', validity_months: null },
  ],
  required_medical_exam_codes: ['AUDIO', 'SPIRO'],
  required_ppe_product_ids: ['ppe-1'],
  is_active: true,
  version: 3,
};

const wrap = <T>(data: T) => ({ success: true, message: '', data });

describe('HseRequirementsPageComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let hr: { getPositions: ReturnType<typeof vi.fn> };
  let manufacturing: { getWorkCenters: ReturnType<typeof vi.fn> };
  let construction: { getSites: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      requirementMatrices: vi.fn(() => of(wrap([rule]))),
      saveRequirementMatrix: vi.fn((payload: { name: string }, id?: string) =>
        of(wrap({ ...rule, id: id ?? 'r2', name: payload.name })),
      ),
    };
    hr = { getPositions: vi.fn(() => of({ data: [{ id: 'p1', title: 'Forklift operator' }] })) };
    manufacturing = { getWorkCenters: vi.fn(() => of({ data: [{ id: 'wc1', name: 'Press line' }] })) };
    construction = { getSites: vi.fn(() => of({ data: [{ id: 's1', name: 'Site Lugano' }] })) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HseApiService, useValue: api },
        { provide: HrEmployeeApiService, useValue: hr },
        { provide: ManufacturingApiService, useValue: manufacturing },
        { provide: ConstructionApiService, useValue: construction },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HseRequirementsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, internals: fixture.componentInstance as unknown as Internals };
  }

  it('lists the rules with their jurisdiction, certificates and medical protocols as translation keys', async () => {
    const { fixture } = await render();
    const row = fixture.nativeElement.querySelector('[data-testid="rule-r1"]') as HTMLElement;
    const content = fixture.nativeElement.textContent as string;

    expect(content).toContain('HSE.REQ_TITLE');
    expect(content).toContain('HSE.REQ_NEW');
    expect(content).toContain('HSE.REQ_TRAININGS');
    expect(row.textContent).toContain('Forklift driver');
    expect(row.textContent).toContain('IT');
    expect(row.textContent).toContain('HSE.CERT_FORKLIFT');
    expect(row.textContent).toContain('HSE.CERT_FIRST_AID');
    expect(row.textContent).toContain('AUDIO, SPIRO');
    expect(row.textContent).toContain('HSE.REQ_EDIT');
  });

  it('loads the positions, the work centers and the sites for the scope selectors', async () => {
    await render();

    expect(hr.getPositions).toHaveBeenCalledWith({ per_page: 200 });
    expect(manufacturing.getWorkCenters).toHaveBeenCalledWith({ per_page: 200 });
    expect(construction.getSites).toHaveBeenCalledWith({ per_page: 200 });
  });

  it('shows no rule when none is configured', async () => {
    api['requirementMatrices'].mockReturnValue(of(wrap([])));

    const { fixture } = await render();

    expect(fixture.nativeElement.querySelector('[data-testid^="rule-"]')).toBeNull();
  });

  it('is loading until the rules arrive', () => {
    api['requirementMatrices'].mockReturnValue(new Subject<unknown>());

    const fixture = TestBed.createComponent(HseRequirementsPageComponent);
    fixture.detectChanges();

    expect(TestBed.inject(HseStore).loading()).toBe(true);
  });

  it('reports every failed lookup with a translated message', async () => {
    api['requirementMatrices'].mockReturnValue(throwError(() => new Error('down')));
    hr.getPositions.mockReturnValue(throwError(() => new Error('down')));
    manufacturing.getWorkCenters.mockReturnValue(throwError(() => new Error('down')));
    construction.getSites.mockReturnValue(throwError(() => new Error('down')));

    await render();

    expect(messageSpy.error).toHaveBeenCalledTimes(4);
    expect(messageSpy.error).toHaveBeenCalledWith('HSE.LOAD_ERROR');
  });

  it('opens an empty drawer for a new rule that needs a scope before it can be saved', async () => {
    const { fixture, internals } = await render();

    (fixture.nativeElement.querySelector('[data-testid="new-rule"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(internals.drawerOpen()).toBe(true);
    expect(internals.hasScope()).toBe(false);
    expect(document.body.querySelector('[data-testid="rule-form"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="needs-scope"]')?.textContent).toContain(
      'HSE.REQ_NEEDS_SCOPE',
    );
    expect((document.body.querySelector('[data-testid="submit"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('does not save a rule without a name or a scope', async () => {
    const { internals } = await render();
    internals.open();

    internals.submit();
    expect(api['saveRequirementMatrix']).not.toHaveBeenCalled();

    internals.form.patchValue({ name: 'Named only' });
    internals.submit();
    expect(api['saveRequirementMatrix']).not.toHaveBeenCalled();

    internals.form.patchValue({ name: '', siteId: 's1' });
    internals.submit();
    expect(api['saveRequirementMatrix']).not.toHaveBeenCalled();
  });

  it('creates a rule for a scope and closes the drawer', async () => {
    const { internals } = await render();
    internals.open();
    internals.form.patchValue({
      name: '  Crane operator ',
      jurisdiction: 'CH',
      workCenterId: 'wc1',
      hazardClass: ' ',
      trainings: ['crane_operator_gru'],
      medicalCodes: ['VISUS'],
    });

    internals.submit();

    expect(api['saveRequirementMatrix']).toHaveBeenCalledWith(
      {
        name: 'Crane operator',
        jurisdiction: 'CH',
        job_position_id: null,
        work_center_id: 'wc1',
        construction_site_id: null,
        suva_hazard_class: null,
        required_training_types: [{ type: 'crane_operator_gru', validity_months: null }],
        required_medical_exam_codes: ['VISUS'],
        required_ppe_product_ids: [],
        is_active: true,
      },
      undefined,
    );
    expect(internals.drawerOpen()).toBe(false);
    expect(TestBed.inject(HseStore).requirementMatrices().map((item) => item.id)).toEqual(['r2', 'r1']);
  });

  it('edits a rule with its version and keeps the validity of the certificates that stay', async () => {
    const { internals } = await render();
    internals.open(rule);

    expect(internals.form.getRawValue()).toMatchObject({
      name: 'Forklift driver',
      positionId: 'p1',
      hazardClass: 'B2',
      trainings: ['forklift_patentino_muletto', 'first_aid_primo_soccorso'],
      medicalCodes: ['AUDIO', 'SPIRO'],
    });

    internals.form.patchValue({ trainings: ['forklift_patentino_muletto', 'confined_spaces'] });
    internals.submit();

    expect(api['saveRequirementMatrix']).toHaveBeenCalledWith(
      expect.objectContaining({
        expected_version: 3,
        required_ppe_product_ids: ['ppe-1'],
        required_training_types: [
          { type: 'forklift_patentino_muletto', validity_months: 60 },
          { type: 'confined_spaces', validity_months: null },
        ],
      }),
      'r1',
    );
  });

  it('shows the detail of the API on a failed save and keeps the drawer open', async () => {
    const { internals } = await render();
    internals.open(rule);

    api['saveRequirementMatrix'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Rule was changed' } })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('Rule was changed');

    api['saveRequirementMatrix'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: null })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('HSE.SAVE_ERROR');
    expect(internals.drawerOpen()).toBe(true);
  });
});
