import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolCalculatorsApiService } from '@core/api/tool-calculators-api.service';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { MarginCalculatorComponent } from './margin-calculator.component';

const block = {
  price: 100,
  profit: -5,
  markup_percent: null,
  margin_percent: 40,
  vat: 8.1,
  gross: 108.1,
};

describe('MarginCalculatorComponent', () => {
  let fixture: ComponentFixture<MarginCalculatorComponent>;
  let component: MarginCalculatorComponent;
  let api: { vatRates: ReturnType<typeof vi.fn>; calculateMargin: ReturnType<typeof vi.fn> };

  const rest = async () => {
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      vatRates: vi.fn(() =>
        of({
          data: {
            on_date: '2026-03-02',
            countries: [{ country: 'CH', currency: 'CHF', cash_rounding: true, rates: [8.1, 0] }],
          },
        }),
      ),
      calculateMargin: vi.fn(() =>
        of({
          data: { currency: 'CHF', list: block, discounted: block, maximum_discount_percent: 40 },
        }),
      ),
    };
    await TestBed.configureTestingModule({
      imports: [MarginCalculatorComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolCalculatorsApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(MarginCalculatorComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => vi.useRealTimers());

  it('waits for the cost and the known value', async () => {
    component['patch']({ cost: '60' });
    await rest();

    expect(api.calculateMargin).not.toHaveBeenCalled();
  });

  it('sends the parsed input with the standard rate', async () => {
    component['patch']({ cost: '60', mode: 'margin', value: '40', discount: '10' });
    await rest();

    expect(api.calculateMargin).toHaveBeenLastCalledWith({
      country: 'CH',
      vat_rate: 8.1,
      cost: 60,
      mode: 'margin',
      value: 40,
      discount_percent: 10,
    });
    expect(
      element().querySelectorAll('nz-card nz-card').length +
        element().querySelectorAll('app-kpi-card').length,
    ).toBeGreaterThanOrEqual(12);
    expect(element().querySelector('[data-testid="margin-max-discount"]')).not.toBeNull();
    expect(element().querySelector('[data-testid="margin-result"] nz-alert')).not.toBeNull();
  });

  it.each([
    [{ cost: '-1', value: '2' }, 'cost'],
    [{ cost: '1', value: '-2' }, 'value'],
    [{ cost: '1', mode: 'margin' as const, value: '100' }, 'value'],
    [{ cost: '1', mode: 'markup' as const, value: '-101' }, 'value'],
    [{ cost: '1', mode: 'markup' as const, value: 'abc' }, 'value'],
  ])('refuses %o', async (change, field) => {
    component['patch'](change);
    await rest();

    expect(component['errors']()[field as 'cost' | 'value']).not.toBeNull();
    expect(api.calculateMargin).not.toHaveBeenCalled();
  });

  it('leaves out a discount above 100', async () => {
    component['patch']({ cost: '1', value: '2', discount: '101' });
    await rest();

    expect(component['errors']().discount).toBe('TOOLS.MARGIN_CALCULATOR.DISCOUNT_LIMIT');
    expect(api.calculateMargin).toHaveBeenLastCalledWith(
      expect.objectContaining({ discount_percent: null }),
    );
  });

  it('copies the list price figures', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await component['copy']();
    component['patch']({ cost: '60', value: '100' });
    await rest();

    await component['copy']();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('CHF 108.10'));
  });

  it('refills from a draft', () => {
    component['restore']({ country: 'CH', cost: '12', mode: 'markup', value: '5', vatRate: 0 });

    expect(component['vatRate']()).toBe(0);
    expect(component['state']().cost).toBe('12');
  });
});
