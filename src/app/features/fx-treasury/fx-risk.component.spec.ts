import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FxTreasuryApiService, PermissionsService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { FxRiskComponent } from './fx-risk.component';
import { FxTreasuryStore } from './fx-treasury.store';

const row = {
  month: '2026-02',
  bank_balance: '0.00',
  receivables: '1000.00',
  sales_orders: '0.00',
  payables: '0.00',
  purchase_orders: '0.00',
  net_exposure: '1000.00',
  forward_coverage: '300.00',
  uncovered_exposure: '700.00',
  hedge_ratio: '30.00',
  status: 'under_hedged',
};

const matrix = {
  as_of: '2026-01-15',
  reporting_currency: 'CHF',
  months: ['2026-02'],
  currencies: {
    EUR: { is_reporting: false, rows: [row], totals: row, to_reporting_rate: '0.94' },
  },
  summary: {
    net_exposure_reporting: '940.00',
    forward_coverage_reporting: '282.00',
    uncovered_exposure_reporting: '658.00',
    hedge_ratio_overall: '30.00',
    currencies_without_rate: ['USD'],
  },
  policy: { min_ratio: '50', max_ratio: '100' },
  alerts: [
    {
      currency: 'EUR',
      month: '2026-02',
      status: 'under_hedged',
      hedge_ratio: '30.00',
      net_exposure: '1000.00',
      uncovered_exposure: '700.00',
    },
  ],
};

const translateSpy = {
  instant: vi.fn((key: string) => key),
  translate: vi.fn((key: string) => key),
  currentLanguage: signal('en'),
};

describe('FxRiskComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      exposure: vi.fn(() => of({ success: true, message: 'ok', data: matrix, meta: {} })),
      sensitivity: vi.fn(() => of({ success: true, message: 'ok', data: {}, meta: {} })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', component: FxRiskComponent }]),
        FxTreasuryStore,
        { provide: FxTreasuryApiService, useValue: api },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: TranslateService, useValue: translateSpy },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
        provideNzIcons(icons),
      ],
    });
  });

  it('loads the exposure matrix and shows the KPIs, the alerts and the missing rate warning', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', FxRiskComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();

    expect(api['exposure']).toHaveBeenCalledTimes(1);
    const html = harness.routeNativeElement as HTMLElement;
    expect(html.querySelector('[data-testid="fx-overall-ratio"]')).not.toBeNull();
    expect(html.querySelector('[data-testid="fx-alerts"]')).not.toBeNull();
    expect(html.textContent).toContain('FXH.RISK.RATE_MISSING');
  });

  it('reloads the matrix from the toolbar', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/', FxRiskComponent);
    await harness.fixture.whenStable();
    harness.detectChanges();

    (
      (harness.routeNativeElement as HTMLElement).querySelector(
        '[data-testid="fx-risk-refresh"]',
      ) as HTMLButtonElement
    ).click();
    await harness.fixture.whenStable();

    expect(api['exposure']).toHaveBeenCalledTimes(2);
  });
});
