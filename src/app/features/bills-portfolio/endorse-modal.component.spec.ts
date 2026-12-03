import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { BP_OK } from './bills-portfolio.util';
import { EndorseModalComponent } from './endorse-modal.component';
import { PortfolioStore } from './portfolio.store';

interface Internals {
  form: {
    controls: { supplier_id: { setValue: (value: string) => void } };
    getRawValue: () => { supplier_id: string; endorsed_at: string; notes: string };
    patchValue: (value: Record<string, string>) => void;
  };
  amounts: () => Record<string, number>;
  total: () => string;
  mismatch: () => boolean;
  canSubmit: () => boolean;
  setAmount: (item: { ap_open_item_id: string }, value: number | null) => void;
  submit: () => Promise<void>;
}

describe('EndorseModalComponent', () => {
  const store = {
    saving: signal(false),
    suppliers: signal([{ id: 's1', company_name: 'Fornitore SRL', first_name: null, last_name: null }]),
    supplierItems: signal<unknown[]>([]),
    loadSupplierItems: vi.fn(),
    endorse: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const i18n = { translate: vi.fn((key: string) => key), currentLanguage: signal('en') };
  const translate = { instant: vi.fn((key: string) => key) };
  const effect = { id: 'e1', protocol_number: 'P-1', effect_number: 'E-1', amount: '100.00', currency: 'EUR' };
  const itemA = { ap_open_item_id: 'a', document_number: 'FA-1', due_date: '2027-01-01', open_amount: '70.00', currency: 'EUR' };
  const itemB = { ap_open_item_id: 'b', document_number: 'FA-2', due_date: '2027-02-01', open_amount: '60.00', currency: 'EUR' };

  const create = () => {
    const fixture = TestBed.createComponent(EndorseModalComponent);
    fixture.componentRef.setInput('effect', effect);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance as unknown as Internals };
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    store.saving.set(false);
    store.supplierItems.set([]);
    store.loadSupplierItems.mockResolvedValue(undefined);
    store.endorse.mockResolvedValue(BP_OK);
    await TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        { provide: PortfolioStore, useValue: store },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: i18n },
        { provide: TranslateService, useValue: translate },
      ],
    }).compileComponents();
  });

  it('clears the supplier items when it opens and cannot submit without a supplier', () => {
    const { component } = create();

    expect(store.loadSupplierItems).toHaveBeenCalledWith(null);
    expect(component.canSubmit()).toBe(false);
  });

  it('loads the open items of the chosen supplier and can then submit', () => {
    const { component } = create();

    component.form.controls.supplier_id.setValue('s1');

    expect(store.loadSupplierItems).toHaveBeenLastCalledWith('s1');
    expect(component.canSubmit()).toBe(true);
  });

  it('adds up the offsets, drops zero amounts and flags a total that differs from the effect', () => {
    const { component } = create();

    component.setAmount(itemA, 70);
    expect(component.total()).toBe('70.00');
    expect(component.mismatch()).toBe(true);

    component.setAmount(itemB, 30);
    expect(component.total()).toBe('100.00');
    expect(component.mismatch()).toBe(false);

    component.setAmount(itemB, 0);
    component.setAmount(itemA, null);
    expect(component.amounts()).toEqual({});
    expect(component.mismatch()).toBe(false);
  });

  it('never accepts a negative offset', () => {
    const { component } = create();

    component.setAmount(itemA, -5);

    expect(component.amounts()).toEqual({});
  });

  it('blocks submitting while the offsets do not match and while saving', () => {
    const { component } = create();
    component.form.controls.supplier_id.setValue('s1');
    component.setAmount(itemA, 40);

    expect(component.canSubmit()).toBe(false);

    component.setAmount(itemA, 100);
    expect(component.canSubmit()).toBe(true);

    store.saving.set(true);
    expect(component.canSubmit()).toBe(false);
  });

  it('endorses with the allocations and closes on success', async () => {
    const { fixture, component } = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    component.form.controls.supplier_id.setValue('s1');
    component.form.patchValue({ endorsed_at: '2027-03-10', notes: '  ' });
    component.setAmount(itemA, 70);
    component.setAmount(itemB, 30);

    await component.submit();

    expect(store.endorse).toHaveBeenCalledWith('e1', {
      supplier_id: 's1',
      endorsed_at: '2027-03-10',
      allocations: [
        { ap_open_item_id: 'a', amount: 70 },
        { ap_open_item_id: 'b', amount: 30 },
      ],
      notes: null,
    });
    expect(message.success).toHaveBeenCalledWith('portfolio.message.endorsed');
    expect(closed).toHaveBeenCalledOnce();
  });

  it('endorses without allocations when no open item is offset', async () => {
    const { component } = create();
    component.form.controls.supplier_id.setValue('s1');

    await component.submit();

    expect(store.endorse).toHaveBeenCalledWith('e1', expect.objectContaining({ allocations: [] }));
  });

  it('does not call the store when the offsets exceed the effect', async () => {
    const { component } = create();
    component.form.controls.supplier_id.setValue('s1');
    component.setAmount(itemA, 70);
    component.setAmount(itemB, 60);

    await component.submit();

    expect(store.endorse).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and shows the refusal when the endorsement fails', async () => {
    store.endorse.mockResolvedValue({ ok: false, errorKey: 'portfolio.error.not_endorsable', detail: null, errors: {}, context: {} });
    const { fixture, component } = create();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    component.form.controls.supplier_id.setValue('s1');

    await component.submit();

    expect(message.error).toHaveBeenCalledWith('portfolio.error.not_endorsable');
    expect(closed).not.toHaveBeenCalled();
  });
});
