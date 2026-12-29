import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolCamtApiService } from '@core/api/tool-camt-api.service';
import { CamtMovement, CamtView } from '@core/models/tool-camt.model';
import { CamtStatementComponent } from './camt-statement.component';

const base: CamtMovement = {
  row: 0,
  statement: 0,
  booking_date: '2026-03-02',
  value_date: '2026-03-03',
  amount: 100,
  currency: 'CHF',
  status: 'booked',
  reversal: false,
  counterparty: 'Rossi SA',
  counterparty_iban: 'CH9300762011623852957',
  description: 'Invoice 7',
  reference: null,
  bank_reference: 'B1',
  batch: 1,
  original_amount: null,
  original_currency: null,
};

const view: CamtView = {
  statements: [
    {
      index: 0,
      file_name: 'march.xml',
      kind: 'camt.053',
      id: 'S1',
      account: 'CH4431999123000889012',
      currency: 'CHF',
      owner: 'Test SA',
      bank: 'Test Bank',
      from: '2026-03-01',
      to: '2026-03-31',
      opening: { amount: 10, currency: 'CHF', date: '2026-03-01' },
      closing: { amount: 90, currency: 'CHF', date: '2026-03-31' },
    },
  ],
  movements: [
    base,
    {
      ...base,
      row: 1,
      amount: -20,
      status: 'pending',
      reversal: true,
      batch: 2,
      original_amount: 21,
      original_currency: 'EUR',
    },
  ],
  skipped_files: 1,
};

describe('CamtStatementComponent', () => {
  let fixture: ComponentFixture<CamtStatementComponent>;
  let component: CamtStatementComponent;
  let api: { read: ReturnType<typeof vi.fn>; csv: ReturnType<typeof vi.fn> };
  let downloads: string[];
  const file = new File(['<Document/>'], 'march.xml');

  const element = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const elements = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`);
  const load = () => {
    component['load']([file]);
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = {
      read: vi.fn(() => of({ data: view })),
      csv: vi.fn(() => of(new Blob(['a;b']))),
    };
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:csv');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    TestBed.configureTestingModule({
      providers: [{ provide: ToolCamtApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(CamtStatementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.restoreAllMocks());

  it('shows the statements and movements of the files', () => {
    load();

    expect(api.read).toHaveBeenCalledWith([file]);
    expect(element('camt-statement-card')?.textContent).toContain('Test SA');
    expect(elements('camt-row')).toHaveLength(2);
    expect(component['totals']()).toEqual([{ currency: 'CHF', moneyIn: 100, moneyOut: 0 }]);
  });

  it('expands and collapses a movement', () => {
    load();

    component['toggle'](view.movements[1]);
    fixture.detectChanges();
    expect(element('camt-details')).not.toBeNull();

    component['toggle'](view.movements[1]);
    fixture.detectChanges();
    expect(element('camt-details')).toBeNull();
  });

  it('exports the filtered rows', () => {
    load();
    component['direction'].set('out');

    component['exportCsv']();

    expect(api.csv).toHaveBeenCalledWith([file], [1]);
    expect(downloads).toEqual(['march.csv']);
  });

  it('reports a failed export', () => {
    load();
    api.csv.mockReturnValue(throwError(() => new Error('no')));

    component['exportCsv']();

    expect(component['exportFailed']()).toBe(true);
  });

  it('keeps the earlier files and shows the reason when new ones cannot be read', () => {
    load();
    api.read.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'Unreadable' } })),
    );

    load();

    expect(element('camt-error')?.textContent).toContain('Unreadable');
    expect(elements('camt-row')).toHaveLength(2);
  });

  it('drops everything on close', () => {
    load();

    component['close']();
    fixture.detectChanges();

    expect(element('camt-totals')).toBeNull();
    component['exportCsv']();
    expect(api.csv).not.toHaveBeenCalled();
  });
});
