import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { icons } from '../../icons-provider';
import { CreditManagementApiService, TranslateService } from '@core';
import { CreditExposuresComponent } from './credit-exposures.component';
import { CreditWorklistComponent } from './credit-worklist.component';

const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
const translateSpy = {
  instant: vi.fn().mockImplementation((key: string) => key),
  translate: vi.fn().mockImplementation((key: string) => key),
};

function configure(api: Record<string, unknown>): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CreditManagementApiService, useValue: api },
      { provide: NzMessageService, useValue: messageSpy },
      { provide: TranslateService, useValue: translateSpy },
      provideNzIcons(icons),
    ],
  });
}

describe('CreditWorklistComponent', () => {
  const api = { getWorklist: vi.fn() };
  const row = {
    id: 'case-1',
    case_number: 'CC-0001',
    customer_name: 'Acme',
    outstanding_amount: '400.00',
    currency: 'EUR',
    days_overdue: 20,
    next_action_on: '2027-06-20',
    is_action_due: true,
    priority: 'high',
    status: 'open',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getWorklist.mockReturnValue(of({ data: [row] }));
    configure(api);
  });

  it('loads the whole worklist and renders the case', () => {
    const fixture = TestBed.createComponent(CreditWorklistComponent);
    fixture.detectChanges();

    expect(api.getWorklist).toHaveBeenCalledWith({ mine: undefined, due_only: undefined });
    expect(fixture.componentInstance.rows()).toHaveLength(1);
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('CC-0001');
  });

  it('sends the mine and due-only switches only when they are on', () => {
    const fixture = TestBed.createComponent(CreditWorklistComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.mine.set(true);
    component.dueOnly.set(true);
    component.load();

    expect(api.getWorklist).toHaveBeenLastCalledWith({ mine: true, due_only: true });
  });

  it('colours the priority and status tags through the shared palette', () => {
    const fixture = TestBed.createComponent(CreditWorklistComponent);

    expect(fixture.componentInstance.color('disputed')).toBe('red');
    expect(fixture.componentInstance.color('anything-else')).toBe('default');
  });

  it('shows the error and stops loading when the worklist cannot be read', () => {
    api.getWorklist.mockReturnValue(throwError(() => new Error('down')));
    const fixture = TestBed.createComponent(CreditWorklistComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(messageSpy.error).toHaveBeenCalledWith('CREDIT.ACTION_ERROR');
  });
});

describe('CreditExposuresComponent', () => {
  const api = { getExposures: vi.fn() };
  const exposure = {
    customer_id: 'c-1',
    customer_name: 'Acme',
    rating: 'B',
    credit_limit: '1000.00',
    open_invoices: '900.00',
    open_orders: '300.00',
    exposure: '1200.00',
    utilisation_percent: '120.0',
    overdue_amount: '400.00',
    insured_limit: '800.00',
    is_over_limit: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.getExposures.mockReturnValue(of({ data: [exposure] }));
    configure(api);
  });

  it('loads every customer by default and flags the one over the limit', () => {
    const fixture = TestBed.createComponent(CreditExposuresComponent);
    fixture.detectChanges();

    expect(api.getExposures).toHaveBeenCalledWith(false);
    expect(fixture.componentInstance.rows()).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('Acme');
    expect(fixture.nativeElement.textContent).toContain('CREDIT.OVER_LIMIT');
  });

  it('reloads with the over-limit filter', () => {
    const fixture = TestBed.createComponent(CreditExposuresComponent);
    fixture.detectChanges();

    fixture.componentInstance.overLimitOnly.set(true);
    fixture.componentInstance.load();

    expect(api.getExposures).toHaveBeenLastCalledWith(true);
  });

  it('shows the error and stops loading when the exposures cannot be read', () => {
    api.getExposures.mockReturnValue(throwError(() => new Error('down')));
    const fixture = TestBed.createComponent(CreditExposuresComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(messageSpy.error).toHaveBeenCalledWith('CREDIT.ACTION_ERROR');
  });
});
