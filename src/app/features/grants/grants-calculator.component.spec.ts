import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it } from 'vitest';
import { GrDossier, GrDossierPayload, GrSimulation, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { GrantsCalculatorComponent } from './grants-calculator.component';
import { translateSpy } from './grants.testing';

interface FormShape {
  form: { patchValue: (value: Record<string, unknown>) => void };
}

const simulation: GrSimulation = {
  tier: 'tier_2',
  pv_bonus_amount: 3000,
  eligible_basis: 1003000,
  credit_amount: 330450,
  credit_rate_pct: 32.9481,
  brackets: [{ upper_limit: 2500000, amount: 1003000, rate_pct: 40, credit: 401200 }],
  quotas: [{ installment_year: 2027, installment_number: 1, amount: 66090 }],
};

describe('GrantsCalculatorComponent', () => {
  let fixture: ComponentFixture<GrantsCalculatorComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GrantsCalculatorComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(GrantsCalculatorComponent);
    fixture.detectChanges();
  });

  const instance = () =>
    fixture.componentInstance as unknown as FormShape & { payload: () => GrDossierPayload };

  it('keeps the simulate button disabled until the investment is filled in', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-test="simulate"]',
    );

    expect(button?.disabled).toBe(true);

    instance().form.patchValue({ investment_amount: 1000000 });
    fixture.detectChanges();

    expect(button?.disabled).toBe(false);
  });

  it('builds the payload from the form with blanks as null', () => {
    instance().form.patchValue({
      investment_amount: 1000000,
      energy_reduction_facility_pct: 7,
      pv_investment_amount: 100000,
      pv_module_enea_registry_tier: 'tier_130',
      fixed_asset_id: '  ',
    });

    expect(instance().payload()).toEqual({
      fixed_asset_id: null,
      iot_device_id: null,
      investment_amount: 1000000,
      pv_investment_amount: 100000,
      energy_reduction_facility_pct: 7,
      energy_reduction_process_pct: null,
      energy_savings_tep: null,
      pv_module_enea_registry_tier: 'tier_130',
    });
  });

  it('emits the payload when simulating', () => {
    const emitted: GrDossierPayload[] = [];
    fixture.componentInstance.simulate.subscribe((payload) => emitted.push(payload));
    instance().form.patchValue({ investment_amount: 500000 });
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-test="simulate"]')
      ?.click();

    expect(emitted).toHaveLength(1);
    expect(emitted[0].investment_amount).toBe(500000);
  });

  it('shows the result of the simulation: class, credit, brackets and quotas', () => {
    fixture.componentRef.setInput('simulation', simulation);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-test="tier"]')?.textContent).toContain(
      'GRANTS.V.ENERGY_TIER.tier_2',
    );
    expect(element.querySelector('[data-test="credit"]')?.textContent).toContain('330,450');
    expect(element.querySelectorAll('nz-table tbody tr')).toHaveLength(2);
  });

  it('offers the save button only when the dossier can be saved and fills the form from the saved dossier', () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="save-dossier"]'),
    ).toBeNull();

    const dossier = {
      investment_amount: 2000000,
      pv_investment_amount: 0,
      energy_reduction_facility_pct: 12,
      energy_reduction_process_pct: null,
      energy_savings_tep: null,
      pv_module_enea_registry_tier: 'none',
      fixed_asset_id: 'asset-1',
      iot_device_id: null,
    } as unknown as GrDossier;
    fixture.componentRef.setInput('canSave', true);
    fixture.componentRef.setInput('initial', dossier);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="save-dossier"]'),
    ).not.toBeNull();
    expect(instance().payload().investment_amount).toBe(2000000);
    expect(instance().payload().fixed_asset_id).toBe('asset-1');
  });
});
