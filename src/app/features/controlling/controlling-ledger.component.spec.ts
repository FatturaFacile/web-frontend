import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ControllingApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { ControllingLedgerComponent } from './controlling-ledger.component';

interface Internals {
  entries: () => unknown[];
  total: () => number;
  page: () => number;
  loading: () => boolean;
  saving: () => boolean;
  amount: number | null;
  description: string;
  accountCode: string;
  postingDate: Date | null;
  natureFilter: string | null;
  range: Date[];
  canSave: () => boolean;
  reload: () => void;
  goTo: (page: number) => void;
  save: () => void;
}

describe('ControllingLedgerComponent', () => {
  const api = { getLedgerEntries: vi.fn(), createLedgerEntry: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
  const translate = { instant: vi.fn((key: string) => key), translate: vi.fn((key: string) => key) };

  const create = (): Internals => {
    const fixture = TestBed.createComponent(ControllingLedgerComponent);
    fixture.detectChanges();
    return fixture.componentInstance as unknown as Internals;
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    api.getLedgerEntries.mockReturnValue(of({ data: [{ id: 'e1', nature_type: 'opex', source_type: 'manual' }], meta: { total: 40 } }));
    await TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: ControllingApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('loads the first page of the journal and reads the total from the meta', () => {
    const component = create();

    expect(api.getLedgerEntries).toHaveBeenCalledWith({
      date_from: undefined,
      date_to: undefined,
      nature_type: undefined,
      page: 1,
    });
    expect(component.entries()).toHaveLength(1);
    expect(component.total()).toBe(40);
    expect(component.loading()).toBe(false);
  });

  it('falls back to the row count when the response has no meta', () => {
    api.getLedgerEntries.mockReturnValue(of({ data: [{ id: 'a', nature_type: 'capex', source_type: 'manual' }, { id: 'b', nature_type: 'opex', source_type: 'manual' }] }));

    expect(create().total()).toBe(2);
  });

  it('stops loading when the journal cannot be read', () => {
    api.getLedgerEntries.mockReturnValue(throwError(() => new Error('down')));

    expect(create().loading()).toBe(false);
  });

  it('filters by nature and period and goes back to page one, while paging keeps the filters', () => {
    const component = create();

    component.goTo(3);
    expect(api.getLedgerEntries).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

    component.natureFilter = 'capex';
    component.range = [new Date('2027-01-01T12:00:00Z'), new Date('2027-01-31T12:00:00Z')];
    component.reload();

    expect(component.page()).toBe(1);
    expect(api.getLedgerEntries).toHaveBeenLastCalledWith({
      date_from: '2027-01-01',
      date_to: '2027-01-31',
      nature_type: 'capex',
      page: 1,
    });
  });

  it('only allows saving with a date and an amount', () => {
    const component = create();

    expect(component.canSave()).toBe(false);

    component.amount = 120;
    expect(component.canSave()).toBe(true);

    component.postingDate = null;
    expect(component.canSave()).toBe(false);
  });

  it('does not call the API when there is nothing to save', () => {
    create().save();

    expect(api.createLedgerEntry).not.toHaveBeenCalled();
  });

  it('saves an adjustment with empty optional fields as null, then clears the form and reloads', () => {
    api.createLedgerEntry.mockReturnValue(of({ data: {} }));
    const component = create();
    component.amount = 250;
    component.description = '';
    component.accountCode = '';
    component.postingDate = new Date('2027-02-10T12:00:00Z');

    component.save();

    expect(api.createLedgerEntry).toHaveBeenCalledWith({
      posting_date: '2027-02-10',
      nature_type: 'opex',
      amount: 250,
      account_code: null,
      description: null,
    });
    expect(component.saving()).toBe(false);
    expect(component.amount).toBeNull();
    expect(message.success).toHaveBeenCalledWith('CONTROLLING.LEDGER_SAVED');
    expect(api.getLedgerEntries).toHaveBeenCalledTimes(2);
  });

  it('shows the first validation message of a refused adjustment', () => {
    api.createLedgerEntry.mockReturnValue(
      throwError(() => ({ error: { message: 'Invalid', errors: { amount: ['Amount must not be zero'] } } })),
    );
    const component = create();
    component.amount = 0;

    component.save();

    expect(component.saving()).toBe(false);
    expect(message.error).toHaveBeenCalledWith('Amount must not be zero');
  });

  it('falls back to the generic message when the refusal carries no text', () => {
    api.createLedgerEntry.mockReturnValue(throwError(() => new Error('boom')));
    const component = create();
    component.amount = 10;

    component.save();

    expect(message.error).toHaveBeenCalledWith('CONTROLLING.ACTION_FAILED');
  });
});
