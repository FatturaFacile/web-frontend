import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { VatCalculatorComponent } from './vat-calculator.component';

const rates = {
  on_date: '2026-03-02',
  countries: [
    { country: 'CH', currency: 'CHF', cash_rounding: true, rates: [8.1, 2.6, 0] },
    { country: 'IT', currency: 'EUR', cash_rounding: false, rates: [22, 10, 0] },
  ],
};

const calculation = {
  currency: 'CHF',
  rows: [{ rate: 8.1, net: 100, vat: 8.1, gross: 108.1 }],
  groups: [{ rate: 8.1, taxable: 100, vat: 8.1 }],
  subtotal: 100,
  vat_total: 8.1,
  rounding: 0.02,
  total: 108.12,
};

describe('VatCalculatorComponent', () => {
  let fixture: ComponentFixture<VatCalculatorComponent>;
  let component: VatCalculatorComponent;
  let api: { vatRates: ReturnType<typeof vi.fn>; calculateVat: ReturnType<typeof vi.fn> };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const create = async () => {
    await TestBed.configureTestingModule({
      imports: [VatCalculatorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolCalculatorsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(VatCalculatorComponent);
    component = fixture.componentInstance;
    await rest();
  };

  beforeEach(() => {
    vi.useFakeTimers();
    api = {
      vatRates: vi.fn(() => of({ data: rates })),
      calculateVat: vi.fn(() => of({ data: calculation })),
    };
  });

  afterEach(() => vi.useRealTimers());

  const element = () => fixture.nativeElement as HTMLElement;

  it('takes the rates from the API and calculates nothing without an amount', async () => {
    await create();

    expect(api.vatRates).toHaveBeenCalledWith(undefined);
    expect(component['rateOptions']()).toEqual([8.1, 2.6, 0]);
    expect(api.calculateVat).not.toHaveBeenCalled();
    expect(element().querySelector('[data-testid="vat-result"]')).toBeNull();
  });

  it('sends the parsed amounts with the standard rate unless another is chosen', async () => {
    await create();

    component['patchRow'](0, { amount: "1'234.50" });
    component['addRow']();
    component['patchRow'](1, { amount: '10', rate: 2.6 });
    component['addRow']();
    component['patchRow'](2, { amount: '-1' });
    component['patch']({ cashRounding: true });
    await rest();

    expect(api.calculateVat).toHaveBeenLastCalledWith({
      country: 'CH',
      mode: 'net',
      cash_rounding: true,
      rows: [
        { amount: 1234.5, rate: 8.1 },
        { amount: 10, rate: 2.6 },
      ],
    });
    expect(component['rows']()[2].invalid).toBe(true);
    expect(element().querySelector('[data-testid="vat-result"]')).not.toBeNull();

    component['removeRow'](2);
    expect(component['state']().rows).toHaveLength(2);
  });

  it('forgets chosen rates and the rounding when the country changes', async () => {
    await create();
    component['patch']({ cashRounding: true, rows: [{ amount: '5', rate: 2.6 }] });

    component['chooseCountry']('IT');
    await rest();

    expect(api.calculateVat).toHaveBeenLastCalledWith(
      expect.objectContaining({
        country: 'IT',
        cash_rounding: false,
        rows: [{ amount: 5, rate: 22 }],
      }),
    );
  });

  it('asks for the rates of the chosen day and reports a failure', async () => {
    await create();
    api.vatRates.mockReturnValue(throwError(() => new Error('down')));

    component['patch']({ onDate: '2023-06-01' });
    await rest();

    expect(api.vatRates).toHaveBeenLastCalledWith('2023-06-01');
    expect(component['ratesFailed']()).toBe(true);
    expect(element().querySelector('nz-alert')).not.toBeNull();
  });

  it('copies the totals as text', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await create();
    await component['copy']();
    expect(writeText).not.toHaveBeenCalled();

    component['patchRow'](0, { amount: '100' });
    await rest();
    await component['copy']();

    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('CHF 108.12'));
    expect(component['copied']()).toBe(true);
  });

  it('refills from a draft and drops what does not fit', async () => {
    await create();

    component['restore']({
      country: 'IT',
      mode: 'gross',
      rows: [{ amount: 3, rate: 'x' }],
      onDate: 5,
    });

    expect(component['state']()).toEqual({
      country: 'IT',
      mode: 'gross',
      cashRounding: false,
      onDate: '',
      rows: [{ amount: '', rate: null }],
    });
  });
});
